#!/usr/bin/env node
/**
 * EasyEDA Pro zero-dependency helper CLI.
 * Combines official bridge discovery/escape-hatch execution, pre/post-edit PCB
 * snapshot & diff, corrected single-RPC health check, offline .eprj3 inspection,
 * and schematic netlist import via official eda.* APIs.
 */

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT_START = 49620;
const PORT_END = 49629;
const SERVICE_ID = 'easyeda-bridge';
const TMP_DIR = process.env.EASYEDA_TMP_DIR || os.tmpdir();
const VALID_NETLIST_TYPES = ['EasyEDA', 'JLCEDA', 'Protel2', 'PADS', 'Allegro', 'DISA', 'DSNET'];

function resolveBridgeServerPath() {
  const candidates = [
    process.env.EASYEDA_BRIDGE_SERVER,
    path.resolve(__dirname, '..', 'skills', 'easyeda-api', 'scripts', 'bridge-server.mjs'),
    path.resolve(os.homedir(), '.claude', 'skills', 'easyeda-api', 'scripts', 'bridge-server.mjs'),
    path.resolve(os.homedir(), '.codex', 'skills', 'easyeda-api-skill', 'scripts', 'bridge-server.mjs'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

function readTextNoBom(filePath) {
  return fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
}

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq !== -1) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positionals.push(arg);
    }
  }
  return { command: positionals[0] || '', rest: positionals.slice(1), flags };
}

function httpRequest(port, method, reqPath, bodyObj = null, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const payload = bodyObj !== null ? JSON.stringify(bodyObj) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        timeout: timeoutMs,
        headers: payload
          ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
          : {},
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          try {
            const parsed = JSON.parse(raw);
            resolve({ status: res.statusCode ?? 0, data: parsed });
          } catch {
            reject(new Error(`Non-JSON response (${res.statusCode}) from ${reqPath}: ${raw.slice(0, 200)}`));
          }
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error(`Request timeout (${timeoutMs}ms) on ${reqPath}`)));
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function scanBridge() {
  for (let port = PORT_START; port <= PORT_END; port += 1) {
    try {
      const { status, data } = await httpRequest(port, 'GET', '/health', null, 500);
      if (status === 200 && data && data.service === SERVICE_ID) {
        return { port, health: data };
      }
    } catch {
      // Port not listening or not easyeda-bridge
    }
  }
  return null;
}

async function ensureBridge({ allowSpawn = true } = {}) {
  const existing = await scanBridge();
  if (existing) return existing;
  if (!allowSpawn) return null;

  const bridgeServerPath = resolveBridgeServerPath();
  if (!fs.existsSync(bridgeServerPath)) {
    throw new Error(
      `Bridge script not found: ${bridgeServerPath} (set EASYEDA_BRIDGE_SERVER to override)`,
    );
  }
  const child = spawn(process.execPath, [bridgeServerPath], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();

  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 300));
    const found = await scanBridge();
    if (found) return found;
  }
  throw new Error(`Timed out waiting for easyeda-bridge on ports ${PORT_START}-${PORT_END}`);
}

async function executeOnWindow(port, windowId, code, timeoutMs = 60000) {
  if (!windowId) throw new Error('Explicit --window <windowId> is required.');
  const { status, data } = await httpRequest(port, 'POST', '/execute', { code, windowId }, timeoutMs);
  if (status >= 400 || !data || data.success === false) {
    throw new Error(data?.error || `Bridge /execute failed (HTTP ${status})`);
  }
  return data.result;
}

function requireWindowFlag(flags) {
  const w = typeof flags.window === 'string' ? flags.window.trim() : '';
  if (!w) throw new Error('Missing required flag: --window <windowId>');
  return w;
}

async function cmdStatus(flags) {
  const allowSpawn = !flags['no-spawn'];
  const found = await ensureBridge({ allowSpawn });
  if (!found) {
    return {
      ok: false,
      running: false,
      message: `No ${SERVICE_ID} found on ports ${PORT_START}-${PORT_END} (--no-spawn).`,
    };
  }
  const { port, health } = found;
  const winResp = await httpRequest(port, 'GET', '/eda-windows', null, 5000);
  const windows = Array.isArray(winResp.data?.windows) ? winResp.data.windows : [];
  const inspected = [];
  for (const w of windows) {
    const windowId = w.windowId || w.id;
    let projectInfo = null;
    let error = null;
    if (w.connected !== false && windowId) {
      try {
        projectInfo = await executeOnWindow(
          port,
          windowId,
          'return await eda.dmt_Project.getCurrentProjectInfo();',
          10000,
        );
      } catch (err) {
        error = err.message;
      }
    }
    inspected.push({
      windowId,
      connected: w.connected ?? true,
      active: w.active ?? false,
      projectName: projectInfo?.name ?? null,
      projectUuid: projectInfo?.uuid ?? projectInfo?.data?.uuid ?? null,
      error,
    });
  }
  return {
    ok: true,
    running: true,
    port,
    health,
    windows: inspected,
  };
}

async function cmdExec(flags) {
  const windowId = requireWindowFlag(flags);
  let code = typeof flags.code === 'string' ? flags.code : '';
  if (!code && typeof flags.file === 'string') {
    code = readTextNoBom(flags.file);
  }
  if (!code.trim()) throw new Error('Provide --code "<js>" or --file <path>.');
  const { port } = await ensureBridge({ allowSpawn: true });
  const result = await executeOnWindow(port, windowId, code);
  return { ok: true, port, windowId, result };
}

const SNAPSHOT_EDA_CODE = `return await (async () => {
  const safe = async (fn, fallback) => {
    try { return await fn(); } catch { return fallback; }
  };
  const project = await safe(() => eda.dmt_Project.getCurrentProjectInfo(), null);
  const rawComps = await safe(() => eda.pcb_PrimitiveComponent.getAll(), []);
  const components = (rawComps || []).map((c) => {
    const fp = safeSync(() => c.getState_Footprint());
    return {
      primitiveId: safeSync(() => c.getState_PrimitiveId()) ?? null,
      designator: safeSync(() => c.getState_Designator()) ?? '',
      name: safeSync(() => c.getState_Name()) ?? '',
      footprint: fp && typeof fp === 'object' ? (fp.name ?? null) : (fp ?? null),
      x: Number(safeSync(() => c.getState_X()) ?? 0),
      y: Number(safeSync(() => c.getState_Y()) ?? 0),
      rotation: Number(safeSync(() => c.getState_Rotation()) ?? 0),
      layer: safeSync(() => c.getState_Layer()) ?? null,
      locked: Boolean(safeSync(() => c.getState_PrimitiveLock())),
      supplierId: safeSync(() => c.getState_SupplierId()) ?? null,
    };
  });
  function safeSync(fn) { try { return fn(); } catch { return undefined; } }
  const countOf = async (fn) => {
    const arr = await safe(fn, null);
    return Array.isArray(arr) ? arr.length : null;
  };
  const counts = {
    components: components.length,
    pads: await countOf(() => eda.pcb_PrimitivePad.getAll()),
    lines: await countOf(() => eda.pcb_PrimitiveLine.getAll()),
    vias: await countOf(() => eda.pcb_PrimitiveVia.getAll()),
    pours: await countOf(() => eda.pcb_PrimitivePour.getAll()),
  };
  return {
    capturedAt: new Date().toISOString(),
    project: project ? { name: project.name ?? null, uuid: project.uuid ?? null } : null,
    counts,
    components,
  };
})();`;

async function fetchLiveSnapshot(windowId) {
  const { port } = await ensureBridge({ allowSpawn: true });
  return executeOnWindow(port, windowId, SNAPSHOT_EDA_CODE);
}

async function cmdSnapshot(flags) {
  const windowId = requireWindowFlag(flags);
  const snap = await fetchLiveSnapshot(windowId);
  fs.mkdirSync(TMP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outPath = typeof flags.out === 'string' && flags.out.trim()
    ? flags.out.trim()
    : path.join(TMP_DIR, `eda-snapshot-${stamp}.json`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(snap, null, 2), 'utf8');
  return {
    ok: true,
    windowId,
    snapshotPath: outPath,
    project: snap.project,
    counts: snap.counts,
  };
}

function computeSnapshotDiff(baseline, current) {
  const keyOf = (c) => (c.designator && String(c.designator).trim()) || String(c.primitiveId || '');
  const baseMap = new Map();
  for (const c of baseline.components || []) {
    const k = keyOf(c);
    if (k) baseMap.set(k, c);
  }
  const currMap = new Map();
  for (const c of current.components || []) {
    const k = keyOf(c);
    if (k) currMap.set(k, c);
  }

  const added = [];
  const removed = [];
  const changed = [];
  const EPS = 0.01;

  for (const [k, curr] of currMap.entries()) {
    if (!baseMap.has(k)) {
      added.push(curr);
      continue;
    }
    const prev = baseMap.get(k);
    const dx = Number((Number(curr.x ?? 0) - Number(prev.x ?? 0)).toFixed(4));
    const dy = Number((Number(curr.y ?? 0) - Number(prev.y ?? 0)).toFixed(4));
    const dRot = Number((Number(curr.rotation ?? 0) - Number(prev.rotation ?? 0)).toFixed(4));
    const layerChanged = (curr.layer ?? null) !== (prev.layer ?? null);
    if (Math.abs(dx) > EPS || Math.abs(dy) > EPS || Math.abs(dRot) > EPS || layerChanged) {
      changed.push({
        key: k,
        dx,
        dy,
        dRot,
        layerChanged,
        before: { x: prev.x, y: prev.y, rotation: prev.rotation, layer: prev.layer },
        after: { x: curr.x, y: curr.y, rotation: curr.rotation, layer: curr.layer },
      });
    }
  }

  for (const [k, prev] of baseMap.entries()) {
    if (!currMap.has(k)) removed.push(prev);
  }

  const countDeltas = {};
  const bCounts = baseline.counts || {};
  const cCounts = current.counts || {};
  for (const k of new Set([...Object.keys(bCounts), ...Object.keys(cCounts)])) {
    const bv = bCounts[k];
    const cv = cCounts[k];
    countDeltas[k] = {
      before: bv ?? null,
      after: cv ?? null,
      delta: typeof bv === 'number' && typeof cv === 'number' ? cv - bv : null,
    };
  }

  return {
    ok: true,
    baselineCapturedAt: baseline.capturedAt ?? null,
    currentCapturedAt: current.capturedAt ?? null,
    summary: {
      addedCount: added.length,
      removedCount: removed.length,
      changedCount: changed.length,
    },
    countDeltas,
    added,
    removed,
    changed,
  };
}

async function cmdDiff(flags) {
  const baselinePath = typeof flags.baseline === 'string' ? flags.baseline.trim() : '';
  if (!baselinePath) throw new Error('Missing required flag: --baseline <snapshot.json>');
  const baseline = JSON.parse(readTextNoBom(baselinePath));

  let current;
  if (typeof flags.current === 'string' && flags.current.trim()) {
    current = JSON.parse(readTextNoBom(flags.current.trim()));
  } else {
    const windowId = requireWindowFlag(flags);
    current = await fetchLiveSnapshot(windowId);
  }
  return computeSnapshotDiff(baseline, current);
}

const HEALTH_EDA_CODE = `return await (async () => {
  const safe = async (fn, fallback) => {
    try { return await fn(); } catch { return fallback; }
  };
  const safeSync = (fn) => { try { return fn(); } catch { return undefined; } };
  const project = await safe(() => eda.dmt_Project.getCurrentProjectInfo(), null);
  const rawComps = await safe(() => eda.pcb_PrimitiveComponent.getAll(), []);
  const rawPads = await safe(() => eda.pcb_PrimitivePad.getAll(), []);
  const rawLines = await safe(() => eda.pcb_PrimitiveLine.getAll(), []);
  const rawVias = await safe(() => eda.pcb_PrimitiveVia.getAll(), []);
  const rawPours = await safe(() => eda.pcb_PrimitivePour.getAll(), []);
  let drc = null;
  let drcError = null;
  try {
    drc = await eda.pcb_Drc.check(true, false, true);
  } catch (err) {
    drcError = String(err && err.message ? err.message : err);
  }
  const components = (rawComps || []).map((c) => {
    const fp = safeSync(() => c.getState_Footprint());
    return {
      designator: safeSync(() => c.getState_Designator()) ?? '',
      name: safeSync(() => c.getState_Name()) ?? '',
      footprint: fp && typeof fp === 'object' ? (fp.name ?? '') : String(fp ?? ''),
      x: Number(safeSync(() => c.getState_X()) ?? 0),
      y: Number(safeSync(() => c.getState_Y()) ?? 0),
      layer: safeSync(() => c.getState_Layer()) ?? null,
      supplierId: safeSync(() => c.getState_SupplierId()) ?? '',
    };
  });
  const pads = (rawPads || []).map((p) => ({
    net: safeSync(() => p.getState_Net()) ?? '',
    padNumber: safeSync(() => p.getState_PadNumber()) ?? '',
  }));
  const lines = (rawLines || []).map((l) => ({
    net: safeSync(() => l.getState_Net()) ?? '',
    widthMil: Number(safeSync(() => l.getState_LineWidth()) ?? 0),
    layer: safeSync(() => l.getState_Layer()) ?? null,
  }));
  return {
    capturedAt: new Date().toISOString(),
    project: project ? { name: project.name ?? null, uuid: project.uuid ?? null } : null,
    counts: {
      components: components.length,
      pads: pads.length,
      lines: lines.length,
      vias: Array.isArray(rawVias) ? rawVias.length : null,
      pours: Array.isArray(rawPours) ? rawPours.length : null,
    },
    drc: { result: drc, error: drcError },
    components,
    pads,
    lines,
  };
})();`;

function ipc2221Outer1OzAmps(widthMil, tempRiseC = 10) {
  if (!Number.isFinite(widthMil) || widthMil <= 0) return 0;
  // IPC-2221 external trace, 1 oz copper (~1.378 mil)
  const areaMil2 = widthMil * 1.378;
  return 0.048 * Math.pow(tempRiseC, 0.44) * Math.pow(areaMil2, 0.725);
}

async function cmdHealth(flags) {
  const windowId = requireWindowFlag(flags);
  const minClearanceMil = Number(flags['min-clearance-mil'] ?? 40);
  const { port } = await ensureBridge({ allowSpawn: true });
  const raw = await executeOnWindow(port, windowId, HEALTH_EDA_CODE, 90000);

  // 1. BOM summary
  const bomMap = new Map();
  for (const c of raw.components || []) {
    const key = `${c.name}||${c.footprint}||${c.supplierId}`;
    if (!bomMap.has(key)) {
      bomMap.set(key, { name: c.name, footprint: c.footprint, supplierId: c.supplierId, count: 0, designators: [] });
    }
    const item = bomMap.get(key);
    item.count += 1;
    if (c.designator) item.designators.push(c.designator);
  }
  const bom = [...bomMap.values()].map((b) => ({ ...b, designators: b.designators.sort() }));

  // 2. Corrected per-net bottleneck & honest connectivity screening
  const padsByNet = new Map();
  for (const p of raw.pads || []) {
    const net = String(p.net || '').trim();
    if (!net) continue;
    padsByNet.set(net, (padsByNet.get(net) ?? 0) + 1);
  }
  const tracksByNet = new Map();
  for (const l of raw.lines || []) {
    const net = String(l.net || '').trim();
    if (!net) continue;
    if (!tracksByNet.has(net)) tracksByNet.set(net, []);
    if (Number.isFinite(l.widthMil) && l.widthMil > 0) tracksByNet.get(net).push(l.widthMil);
  }

  const allNets = [...new Set([...padsByNet.keys(), ...tracksByNet.keys()])].sort();
  const singlePadNets = [];
  const zeroTrackMultiPadNets = [];
  const bottleneckReport = [];

  for (const net of allNets) {
    const padCount = padsByNet.get(net) ?? 0;
    const widths = tracksByNet.get(net) ?? [];
    if (padCount === 1) singlePadNets.push({ net, padCount, trackCount: widths.length });
    else if (padCount >= 2 && widths.length === 0) zeroTrackMultiPadNets.push({ net, padCount });

    if (widths.length > 0) {
      const minWidthMil = Math.min(...widths);
      const maxWidthMil = Math.max(...widths);
      const estA = ipc2221Outer1OzAmps(minWidthMil, 10);
      bottleneckReport.push({
        net,
        padCount,
        trackCount: widths.length,
        minWidthMil: Number(minWidthMil.toFixed(2)),
        maxWidthMil: Number(maxWidthMil.toFixed(2)),
        estimatedBottleneck1Oz10CA: Number(estA.toFixed(3)),
      });
    }
  }
  bottleneckReport.sort((a, b) => a.minWidthMil - b.minWidthMil);

  // 3. Same-layer component center proximity hints
  const proximityHints = [];
  const comps = raw.components || [];
  for (let i = 0; i < comps.length; i += 1) {
    for (let j = i + 1; j < comps.length; j += 1) {
      const a = comps[i];
      const b = comps[j];
      if (a.layer !== b.layer) continue;
      const dist = Math.hypot(Number(a.x) - Number(b.x), Number(a.y) - Number(b.y));
      if (dist < minClearanceMil) {
        proximityHints.push({
          a: a.designator,
          b: b.designator,
          layer: a.layer,
          centerDistanceMil: Number(dist.toFixed(2)),
        });
      }
    }
  }

  return {
    ok: true,
    windowId,
    capturedAt: raw.capturedAt,
    project: raw.project,
    counts: raw.counts,
    drc: raw.drc,
    connectivityScreening: {
      totalNamedNets: allNets.length,
      singlePadNets,
      zeroTrackMultiPadNets,
      note: 'zeroTrackMultiPadNets may still be connected via copper pours/planes; physical connectivity MUST be verified via save-reopen, pour rebuild, and native DRC.',
    },
    currentBottleneckReport: {
      note: 'Calculated from the narrowest track segment (minWidthMil) per net using IPC-2221 1oz/10C estimate — NOT summed track widths. Estimate only.',
      nets: bottleneckReport,
    },
    proximityHints: {
      thresholdCenterMil: minClearanceMil,
      pairs: proximityHints,
    },
    bom: {
      uniqueItems: bom.length,
      items: bom,
    },
  };
}

const EPRJ3_EXTS = new Set(['.eprj3', '.esch2', '.epcb2', '.epan2', '.ecfg', '.evar']);

function collectFiles(rootDir, subDir, ext) {
  const abs = path.join(rootDir, subDir);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) return [];
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.toLowerCase().endsWith(ext)) out.push(path.relative(rootDir, full));
    }
  };
  walk(abs);
  return out.sort();
}

function cmdEprj3Info(rest, flags) {
  const target = (rest[0] || flags.path || '').toString().trim();
  if (!target) throw new Error('Provide an .eprj3 project directory or source file path.');
  if (!fs.existsSync(target)) throw new Error(`Path does not exist: ${target}`);

  const stat = fs.statSync(target);
  if (stat.isFile()) {
    const ext = path.extname(target).toLowerCase();
    if (!EPRJ3_EXTS.has(ext)) throw new Error(`Unsupported eprj3 file extension: ${ext}`);
    const raw = readTextNoBom(target);
    if (ext === '.eprj3') {
      const json = JSON.parse(raw);
      return { ok: true, kind: 'project-index', file: path.basename(target), sizeBytes: Buffer.byteLength(raw), json };
    }
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const byType = {};
    let parsed = 0;
    let failed = 0;
    let meta = null;
    for (const line of lines) {
      try {
        const obj = JSON.parse(line);
        parsed += 1;
        const t = Array.isArray(obj) ? String(obj[0] ?? 'ARRAY') : String(obj?.type ?? 'UNKNOWN');
        byType[t] = (byType[t] ?? 0) + 1;
        if (t === 'META' && meta === null) meta = obj;
      } catch {
        failed += 1;
      }
    }
    return {
      ok: true,
      kind: 'source-records',
      file: path.basename(target),
      totalLines: lines.length,
      parsedRecords: parsed,
      failedLines: failed,
      recordTypes: byType,
      meta,
    };
  }

  const entries = fs.readdirSync(target);
  const indexFile = entries.find((f) => f.toLowerCase().endsWith('.eprj3')) || null;
  let index = null;
  if (indexFile) {
    try {
      index = JSON.parse(readTextNoBom(path.join(target, indexFile)));
    } catch {
      index = null;
    }
  }
  return {
    ok: true,
    kind: 'project-directory',
    path: target,
    indexFile,
    indexKeys: index ? Object.keys(index) : [],
    schematics: collectFiles(target, 'sch', '.esch2'),
    pcbs: collectFiles(target, 'pcb', '.epcb2'),
    panels: collectFiles(target, 'panel', '.epan2'),
    configs: collectFiles(target, '.', '.ecfg'),
  };
}

async function cmdImportNetlist(flags) {
  const windowId = requireWindowFlag(flags);
  const netlistType = typeof flags.type === 'string' ? flags.type.trim() : '';
  const filePath = typeof flags.file === 'string' ? flags.file.trim() : '';
  if (!VALID_NETLIST_TYPES.includes(netlistType)) {
    throw new Error(`Invalid --type "${netlistType}". Must be one of: ${VALID_NETLIST_TYPES.join(', ')}`);
  }
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error(`Netlist file not found: ${filePath}`);
  }
  const netlist = readTextNoBom(filePath);
  const { port } = await ensureBridge({ allowSpawn: true });
  const code = `await eda.sch_Netlist.setNetlist(${JSON.stringify(netlistType)}, ${JSON.stringify(netlist)}); return { imported: true, type: ${JSON.stringify(netlistType)}, length: ${netlist.length} };`;
  const result = await executeOnWindow(port, windowId, code);
  return { ok: true, port, windowId, result };
}

function usage() {
  return `Usage: node tools/easyeda-helper.mjs <subcommand> [options]

Subcommands:
  status [--no-spawn]
  exec --window <id> (--code <js> | --file <path>)
  snapshot --window <id> [--out <path>]
  diff --window <id> --baseline <snapshot.json> [--current <snapshot.json>]
  health --window <id> [--min-clearance-mil 40]
  eprj3-info <project-dir-or-file>
  import-netlist --window <id> --type <${VALID_NETLIST_TYPES.join('|')}> --file <netlistPath>

Environment Variables (optional):
  EASYEDA_BRIDGE_SERVER  Override path to bridge-server.mjs
  EASYEDA_TMP_DIR        Override directory for snapshot/temp outputs (default: os.tmpdir())
`;
}

async function main() {
  const { command, rest, flags } = parseArgs(process.argv.slice(2));
  if (!command || flags.help || flags.h || command === '--help' || command === 'help') {
    process.stdout.write(usage());
    return;
  }

  let out;
  switch (command) {
    case 'status':
      out = await cmdStatus(flags);
      break;
    case 'exec':
      out = await cmdExec(flags);
      break;
    case 'snapshot':
      out = await cmdSnapshot(flags);
      break;
    case 'diff':
      out = await cmdDiff(flags);
      break;
    case 'health':
      out = await cmdHealth(flags);
      break;
    case 'eprj3-info':
      out = cmdEprj3Info(rest, flags);
      break;
    case 'import-netlist':
      out = await cmdImportNetlist(flags);
      break;
    default:
      throw new Error(`Unknown subcommand: ${command}\n\n${usage()}`);
  }
  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
}

main().catch((err) => {
  process.stderr.write(JSON.stringify({ ok: false, error: err?.message || String(err) }, null, 2) + '\n');
  process.exit(1);
});
