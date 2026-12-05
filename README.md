# EasyEDA Pro Production Skills

[English](./README.md) | [简体中文](./README.zh-CN.md) | [AI Index (`llms.txt`)](./llms.txt) | [Drop-in Guardrails (`AGENTS.md`)](./AGENTS.md)

Production-hardened **EasyEDA Pro (嘉立创EDA专业版)** Agent Skills, verified **JLCPCB SMT & stackup/impedance engineering playbooks**, and a **zero-dependency Node.js CLI (`tools/easyeda-helper.mjs`)** for live multi-window debugging, pre/post-edit PCB snapshot diffs, single-RPC health audits, offline `.eprj3` inspection, and netlist import.

Designed for **Claude Code**, **OpenAI Codex**, **Antigravity**, **Cursor**, **OpenCode**, and any agent supporting the [Agent Skills](https://agentskills.io/) specification.

---

## Architecture

```text
┌──────────────────────┐     CLI / JSON     ┌─────────────────────────────┐
│  AI Coding Agent     │ ◄────────────────► │ tools/easyeda-helper.mjs    │
│  (Claude / Codex /   │                    │ status | exec | snapshot    │
│   Antigravity / ...) │                    │ diff | health | eprj3-info  │
└──────────┬───────────┘                    │ import-netlist              │
           │                                └──────────────┬──────────────┘
           │ Offline .eprj3 scripts                        │ HTTP (ports 49620-49629)
           ▼                                               ▼
┌──────────────────────┐                    ┌─────────────────────────────┐
│ skills/easyeda-eprj3 │                    │ Bridge Server (Node.js)     │
│ (JSON-Lines .eprj3)  │                    │ skills/easyeda-api/scripts  │
└──────────────────────┘                    └──────────────┬──────────────┘
                                                           │ WebSocket
                                                           ▼
                                            ┌─────────────────────────────┐
                                            │ EasyEDA Pro Desktop Client  │
                                            │ (run-api-gateway extension) │
                                            └─────────────────────────────┘
```

---

## What This Pack Solves Beyond Upstream Official Skills

Upstream EasyEDA skills provide raw API docs and basic scripts, but real hardware design sessions expose failure modes that cause naive AI workflows to silently corrupt layouts, hallucinate unavailable BOM parts, or ship unverified boards. Every rule and tool in this repository was distilled from real PCB iterations:

| Failure Mode in Naive AI EDA Workflows | Production Solution Included in This Repo | Where |
|---|---|---|
| **Wrong-window / wrong-project edits** when multiple EasyEDA windows are open | Dynamic port scan (`49620–49629`), `service === "easyeda-bridge"` handshake verification, explicit `--window <id>`, and mandatory `dmt_Project.getCurrentProjectInfo()` UUID check before any write | `tools/easyeda-helper.mjs` (`status`, `exec`), `skills/easyeda-api/SKILL.md` |
| **Untracked regressions** during scripted PCB edits | Single-RPC pre/post-edit PCB `snapshot` & structured `diff` (tracks added/removed components, X/Y/rotation/layer/lock/LCSC changes, primitive count deltas) | `tools/easyeda-helper.mjs` (`snapshot`, `diff`) |
| **False-positive "DRC = 0" & stale connectivity cache** after programmatic vias/tracks | Mandatory save → close/reopen → repour all affected copper → native `pcb_Drc.check(true, true, true)` + single-RPC `health` audit (BOM summary, bottleneck `minWidthMil` IPC-2221 ampacity, single-pad/unrouted nets, same-layer clearance) + real Gerber/Gerbonara inspection | `tools/easyeda-helper.mjs` (`health`), `skills/easyeda-api/references/pcb-build-verification.md` |
| **Out-of-stock, non-SMT, or high-feeder-fee BOM parts** & broken library UUIDs | No-login live JLCPCB SMT API query (`POST https://jlcpcb.com/api/overseas-pcb-order/v1/shoppingCart/smtGood/selectSmtComponentList`) reading `stockCount`, `canPresaleNumber`, `base` / `preferredComponentFlag` (¥0 feeder fee), and tiered pricing — plus 4 documented API pitfalls (client-side `preferredComponentFlag` filter, omitting `"16V"` on Basic caps, `"Ω"` for MΩ resistors, batching `getByLcscIds` 3–4 IDs + `lib_Device.get` non-null guard against hanging UUIDs like `C96123`) | `skills/easyeda-api/SKILL.md`, `skills/easyeda-eprj3/SKILL.md`, `skills/easyeda-schematic-net-fanout/SKILL.md`, `AGENTS.md` |
| **Unverified stackups & guessed impedance widths** | Verified JLCPCB stackup & calculator evidence pack: 2-layer `JLC0216A` (90 Ω USB diff: W=29 mil, S=8 mil), 4-layer `JLC04161H-3313` (50 Ω L1/L2: W=5.9 mil; 90 Ω diff: W=6.1 mil, S=8 mil), 4-layer `JLC04161H-7628` (50 Ω L1/L2: W=13.8 mil, official calc 49.957 Ω + JSON evidence + programmatic `tools.jlc.com` WebSocket solver method) + hard gate keeping controlled-impedance nets unrouted until fab parameters are confirmed | `skills/easyeda-api/SKILL.md`, `skills/easyeda-api/references/jlc-7628-50ohm-L1.md`, `skills/easyeda-api/references/jlc-7628-50ohm-evidence.json`, `skills/easyeda-api/references/user-*.png` |
| **Auto-router geometric defects & DFM traps** | Freerouting DSN/SES workflow protecting critical nets; exact 45°/arc corner rebuild; zero-length/degenerate segment & offset-endpoint cleanup; uniform trace width (no mid-trace neckdown — detour or change layers instead); no Layer-1 traces/vias under SMD R/C/L bodies; crystal layout + true `NO_POURS` keepout (not `NO_WIRES`/`NO_COMPONENTS`); default teardrops before delivery; strict LCSC / EasyEDA built-in library sourcing (no hallucinated custom parts) | `skills/easyeda-api/SKILL.md`, `skills/easyeda-api/references/pcb-build-verification.md`, `AGENTS.md` |

---

## Repository Layout

```text
easyeda-pro-production-skills/
├── README.md                                  # This document (English)
├── README.zh-CN.md                            # Chinese documentation
├── llms.txt                                   # Concise AI-agent entry index
├── AGENTS.md                                  # Portable drop-in Hardware/EDA guardrails
├── LICENSE                                    # MIT License + upstream attributions
├── tools/
│   └── easyeda-helper.mjs                     # Zero-dependency Node.js CLI (7 subcommands)
└── skills/
    ├── easyeda-api/                           # Live EasyEDA Pro API + Bridge + Production Playbooks
    │   ├── SKILL.md                           # 939-line production-hardened skill guide
    │   ├── scripts/bridge-server.mjs          # Official HTTP/WS bridge server (ports 49620-49629)
    │   ├── references/
    │   │   ├── pcb-build-verification.md      # End-to-end build, SES import, DRC & Gerber checklist
    │   │   ├── jlc-7628-50ohm-L1.md           # Verified JLC04161H-7628 50Ω L1/L2 & API query method
    │   │   ├── jlc-7628-50ohm-evidence.json   # Raw official solver parameters & response evidence
    │   │   ├── user-stackup-JLC04161H-3313.png
    │   │   ├── user-impedance-JLC04161H-3313-50ohm-L1.png
    │   │   ├── user-impedance-JLC04161H-3313-90ohm.png
    │   │   ├── user-impedance-JLC0216A-90ohm.png
    │   │   └── (120+ classes, 62 enums, 70 interfaces)
    │   ├── format/, guide/, user-guide/       # Document source specs & extension guides
    │   └── package.json
    ├── easyeda-eprj3/                         # Offline folder-based .eprj3 authoring + production rules
    │   ├── SKILL.md                           # Hardened with LCSC-only, SMT stock & PCB DFM rules
    │   ├── scripts/, templates/, docs/, examples/, test/
    │   └── package.json
    └── easyeda-schematic-net-fanout/          # Module-box schematic placement & net-fanout workflow
        ├── SKILL.md                           # Hardened with coordinate units, pitfalls & SMT checks
        └── references/
```

> **Companion Requirement for `.eprj3` Authoring:** `skills/easyeda-eprj3` requires the unmodified upstream format specification repo [`easyeda/easyeda-pro-format-skill`](https://github.com/easyeda/easyeda-pro-format-skill) to be installed alongside it (omitted here to avoid duplicating 1,400+ unchanged upstream schema files).

---

## Quick Start

### 1. Clone and install bridge dependencies

```bash
git clone https://github.com/c123178/easyeda-pro-production-skills.git
cd easyeda-pro-production-skills

# Install Node.js dependencies for the EasyEDA WebSocket bridge server
cd skills/easyeda-api
npm install
cd ../..
```

Install the official [`run-api-gateway`](https://jlc-ext.com/item/oshwhub/run-api-gateway) extension inside EasyEDA Pro Desktop.

### 2. Wire into your AI coding assistant

Copy or symlink the folders under `skills/` into your agent's skill directory:
- **Claude Code**: `~/.claude/skills/` (or project `.claude/skills/`)
- **OpenAI Codex**: `~/.codex/skills/`
- **Antigravity / Cursor / OpenCode**: add `skills/*` to your configured skill paths and optionally include `AGENTS.md` in your hardware project root.

### 3. Run `tools/easyeda-helper.mjs` (Zero Dependencies, Node.js 18+)

```bash
# 1. Discover (or auto-spawn) easyeda-bridge and list every connected window + project UUID
node tools/easyeda-helper.mjs status

# 2. Capture a read-only baseline snapshot before editing a PCB
node tools/easyeda-helper.mjs snapshot --window <windowId>

# 3. Execute arbitrary eda.* API code on an explicit window
node tools/easyeda-helper.mjs exec --window <windowId> --code "return await eda.dmt_Project.getCurrentProjectInfo();"

# 4. Diff post-edit PCB state against the baseline snapshot
node tools/easyeda-helper.mjs diff --window <windowId> --baseline <snapshot.json>

# 5. Run single-RPC pre-delivery health audit (BOM, native DRC, bottleneck IPC-2221 ampacity, clearances)
node tools/easyeda-helper.mjs health --window <windowId> --min-clearance-mil 40

# 6. Inspect an offline .eprj3 project or .esch2/.epcb2 JSON-Lines file
node tools/easyeda-helper.mjs eprj3-info ./path/to/project.eprj3

# 7. Import a netlist into the active schematic
node tools/easyeda-helper.mjs import-netlist --window <windowId> --type EasyEDA --file ./netlist.enet
```

**Optional Environment Variables:**
- `EASYEDA_BRIDGE_SERVER` — Override path to `bridge-server.mjs` (auto-resolves `skills/easyeda-api/scripts/bridge-server.mjs` by default).
- `EASYEDA_TMP_DIR` — Override directory for snapshot JSON outputs (defaults to `os.tmpdir()`).

---

## Upstream Attribution & License

Released under the [MIT License](./LICENSE).

This repository builds upon and extends the following upstream open-source projects (whose original licenses and companion documentation are preserved):
- [`easyeda/easyeda-api-skill`](https://github.com/easyeda/easyeda-api-skill) (JLCEDA, MIT)
- [`easyeda/easyeda-eprj3-skill`](https://github.com/easyeda/easyeda-eprj3-skill) (MIT)
- [`easyeda/easyeda-enhanced-schematic-skill`](https://github.com/easyeda/easyeda-enhanced-schematic-skill) (MIT)
- Companion spec referenced by `easyeda-eprj3`: [`easyeda/easyeda-pro-format-skill`](https://github.com/easyeda/easyeda-pro-format-skill)
