#!/usr/bin/env node
/**
 * Repository self-verification script for CI and pre-PR checks.
 * Zero external dependencies; requires Node.js 18+.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function runNode(args) {
  return execFileSync(process.execPath, args, {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function checkHelperCli() {
  runNode(['--check', 'tools/easyeda-helper.mjs']);
  const helpOut = runNode(['tools/easyeda-helper.mjs', '--help']);
  assert(helpOut.includes('Usage: node tools/easyeda-helper.mjs'), 'Missing usage header in --help output');

  const rawInfo = runNode(['tools/easyeda-helper.mjs', 'eprj3-info', 'skills/easyeda-eprj3/examples/blink']);
  const info = JSON.parse(rawInfo);
  assert(info.ok === true, 'eprj3-info returned ok !== true');
  assert(info.kind === 'project-directory', `Expected project-directory, got ${info.kind}`);
  assert(info.indexFile === 'blink.eprj3', `Expected blink.eprj3, got ${info.indexFile}`);
  assert(Array.isArray(info.schematics) && info.schematics.length >= 1, 'Expected >= 1 schematic');
  assert(Array.isArray(info.pcbs) && info.pcbs.length >= 1, 'Expected >= 1 pcb');
}

function checkSkillFrontmatter() {
  const skills = [
    'skills/easyeda-api/SKILL.md',
    'skills/easyeda-eprj3/SKILL.md',
    'skills/easyeda-schematic-net-fanout/SKILL.md',
    'skills/troubleshooting-rules/SKILL.md',
  ];
  for (const rel of skills) {
    const abs = path.join(repoRoot, rel);
    assert(fs.existsSync(abs), `Missing skill file: ${rel}`);
    const content = fs.readFileSync(abs, 'utf8').replace(/^\uFEFF/, '');
    const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    assert(m, `Missing YAML frontmatter in ${rel}`);
    const fm = m[1];
    assert(/^name:\s*\S+/m.test(fm), `Missing non-empty 'name:' in frontmatter of ${rel}`);
    assert(/^description:\s*\S+/m.test(fm), `Missing non-empty 'description:' in frontmatter of ${rel}`);
  }
  return skills.length;
}

function checkMarkdownLinks() {
  const docs = ['README.md', 'README.zh-CN.md', 'llms.txt'];
  let checked = 0;
  const linkRegex = /\[[^\]]*\]\(([^)]+)\)/g;

  for (const rel of docs) {
    const docAbs = path.join(repoRoot, rel);
    assert(fs.existsSync(docAbs), `Missing documentation file: ${rel}`);
    const content = fs.readFileSync(docAbs, 'utf8');
    // Strip fenced code blocks before scanning Markdown links
    const withoutFences = content.replace(/```[\s\S]*?```/g, '');
    let match;
    while ((match = linkRegex.exec(withoutFences)) !== null) {
      const rawTarget = match[1].trim();
      if (!rawTarget || /^(https?:|#|mailto:)/i.test(rawTarget)) continue;
      const cleanTarget = rawTarget.split('#')[0].split('?')[0].trim();
      if (!cleanTarget) continue;
      const resolved = path.resolve(path.dirname(docAbs), cleanTarget);
      assert(fs.existsSync(resolved), `Broken relative link in ${rel}: ${rawTarget}`);
      checked += 1;
    }
  }
  return checked;
}

function checkPluginManifest() {
  const manifestPath = path.join(repoRoot, '.claude-plugin', 'marketplace.json');
  assert(fs.existsSync(manifestPath), 'Missing .claude-plugin/marketplace.json');
  const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert(parsed.name === 'easyeda-pro-production-skills', 'Invalid marketplace manifest name');
  assert(Array.isArray(parsed.plugins) && parsed.plugins.length >= 1, 'Missing plugins array in marketplace.json');
  for (const plugin of parsed.plugins) {
    for (const skillPath of plugin.skills || []) {
      const resolved = path.resolve(repoRoot, skillPath);
      assert(fs.existsSync(resolved), `Missing skill path in marketplace.json: ${skillPath}`);
    }
  }
}

checkHelperCli();
const skillCount = checkSkillFrontmatter();
const linksChecked = checkMarkdownLinks();
checkPluginManifest();

process.stdout.write(
  JSON.stringify(
    {
      ok: true,
      checksPassed: {
        helperCli: true,
        eprj3Sample: true,
        skillFrontmatters: skillCount,
        relativeDocLinksChecked: linksChecked,
        pluginManifest: true,
      },
    },
    null,
    2,
  ) + '\n',
);
