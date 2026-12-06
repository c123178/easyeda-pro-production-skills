# EasyEDA Pro Production Skills

[![CI](https://github.com/c123178/easyeda-pro-production-skills/actions/workflows/ci.yml/badge.svg)](https://github.com/c123178/easyeda-pro-production-skills/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/c123178/easyeda-pro-production-skills)](https://github.com/c123178/easyeda-pro-production-skills/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-339933.svg)](https://nodejs.org/)
[![Agent Skills: 4](https://img.shields.io/badge/Agent%20Skills-4-purple.svg)](#repository-layout)
[![CLI: Zero Dependencies](https://img.shields.io/badge/CLI-Zero%20Dependencies-orange.svg)](./tools/easyeda-helper.mjs)

[English](./README.md) | [简体中文](./README.zh-CN.md) | [AI Index (`llms.txt`)](./llms.txt) | [Drop-in Guardrails (`AGENTS.md`)](./AGENTS.md) | [Contributing](./CONTRIBUTING.md)

Production-hardened **EasyEDA Pro (嘉立创EDA专业版)** Agent Skills, verified **JLCPCB SMT & stackup/impedance engineering playbooks**, and a **zero-dependency Node.js CLI (`tools/easyeda-helper.mjs`)** for live multi-window debugging, pre/post-edit PCB snapshot diffs, single-RPC health audits, offline `.eprj3` inspection, and netlist import.

Designed for **Claude Code**, **OpenAI Codex**, **Antigravity**, **Cursor**, **OpenCode**, and any agent supporting the [Agent Skills](https://agentskills.io/) specification.

---

## One-Line Install

```bash
# Install all 4 production skills via skills.sh CLI
npx skills add c123178/easyeda-pro-production-skills

# Or install a single skill for a specific agent
npx skills add c123178/easyeda-pro-production-skills --skill easyeda-api -a claude-code
```

---

## Architecture

```mermaid
flowchart LR
  Agent["AI Coding Agent<br/>(Claude Code / Codex / Antigravity / Cursor)"]
  CLI["tools/easyeda-helper.mjs<br/>status | exec | snapshot | diff | health | eprj3-info | import-netlist"]
  Bridge["Bridge Server (Node.js)<br/>HTTP/WS 127.0.0.1:49620-49629"]
  Client["EasyEDA Pro Desktop Client<br/>(run-api-gateway extension)"]
  Eprj3["skills/easyeda-eprj3<br/>Offline .eprj3 JSON-Lines Scripts"]

  Agent <-->|"CLI / JSON"| CLI
  CLI <-->|"HTTP /health, /eda-windows, /execute"| Bridge
  Bridge <-->|"WebSocket"| Client
  Agent -->|"Offline authoring"| Eprj3
```

---

## What This Pack Solves Beyond Upstream Official Skills

Upstream EasyEDA skills provide raw API docs and basic scripts, but real hardware design sessions expose failure modes that cause naive AI workflows to silently corrupt layouts, hallucinate unavailable BOM parts, or ship unverified boards. Every rule and tool in this repository was distilled from real PCB iterations:

| Failure Mode in Naive AI EDA Workflows | Production Solution Included in This Repo | Where |
|---|---|---|
| **Wrong-window / wrong-project edits** when multiple EasyEDA windows are open | Dynamic port scan (`49620–49629`), `service === "easyeda-bridge"` handshake verification, explicit `--window <id>`, and mandatory `dmt_Project.getCurrentProjectInfo()` UUID check before any write | [`tools/easyeda-helper.mjs`](./tools/easyeda-helper.mjs) (`status`, `exec`), [`skills/easyeda-api/SKILL.md`](./skills/easyeda-api/SKILL.md) |
| **Untracked regressions** during scripted PCB edits | Single-RPC pre/post-edit PCB `snapshot` & structured `diff` (tracks added/removed components, X/Y/rotation/layer/lock/LCSC changes, primitive count deltas) | [`tools/easyeda-helper.mjs`](./tools/easyeda-helper.mjs) (`snapshot`, `diff`) |
| **False-positive "DRC = 0" & stale connectivity cache** after programmatic vias/tracks | Mandatory save → close/reopen → repour all affected copper → native `pcb_Drc.check(true, true, true)` + single-RPC `health` audit (BOM summary, bottleneck `minWidthMil` IPC-2221 ampacity, single-pad/unrouted nets, same-layer clearance) + real Gerber/Gerbonara inspection | [`tools/easyeda-helper.mjs`](./tools/easyeda-helper.mjs) (`health`), [`pcb-build-verification.md`](./skills/easyeda-api/references/pcb-build-verification.md) |
| **Out-of-stock, non-SMT, or high-feeder-fee BOM parts** & broken library UUIDs | No-login live JLCPCB SMT API query (`POST https://jlcpcb.com/api/overseas-pcb-order/v1/shoppingCart/smtGood/selectSmtComponentList`) reading `stockCount`, `canPresaleNumber`, `base` / `preferredComponentFlag` (¥0 feeder fee), and tiered pricing — plus 4 documented API pitfalls (client-side `preferredComponentFlag` filter, omitting `"16V"` on Basic caps, `"Ω"` for MΩ resistors, batching `getByLcscIds` 3–4 IDs + `lib_Device.get` non-null guard against hanging UUIDs like `C96123`) | [`skills/easyeda-api/SKILL.md`](./skills/easyeda-api/SKILL.md), [`skills/easyeda-eprj3/SKILL.md`](./skills/easyeda-eprj3/SKILL.md), [`skills/easyeda-schematic-net-fanout/SKILL.md`](./skills/easyeda-schematic-net-fanout/SKILL.md), [`AGENTS.md`](./AGENTS.md) |
| **Unverified stackups & guessed impedance widths** | Verified JLCPCB stackup & calculator evidence pack: 2-layer `JLC0216A` (90 Ω USB diff: W=29 mil, S=8 mil), 4-layer `JLC04161H-3313` (50 Ω L1/L2: W=5.9 mil; 90 Ω diff: W=6.1 mil, S=8 mil), 4-layer `JLC04161H-7628` (50 Ω L1/L2: W=13.8 mil, official calc 49.957 Ω + JSON evidence + programmatic `tools.jlc.com` WebSocket solver method) + hard gate keeping controlled-impedance nets unrouted until fab parameters are confirmed | [`skills/easyeda-api/SKILL.md`](./skills/easyeda-api/SKILL.md), [`jlc-7628-50ohm-L1.md`](./skills/easyeda-api/references/jlc-7628-50ohm-L1.md), [`jlc-7628-50ohm-evidence.json`](./skills/easyeda-api/references/jlc-7628-50ohm-evidence.json) |
| **Auto-router geometric defects & DFM traps** | Freerouting DSN/SES workflow protecting critical nets; exact 45°/arc corner rebuild; zero-length/degenerate segment & offset-endpoint cleanup; uniform trace width (no mid-trace neckdown — detour or change layers instead); no Layer-1 traces/vias under SMD R/C/L bodies; crystal layout + true `NO_POURS` keepout (not `NO_WIRES`/`NO_COMPONENTS`); default teardrops before delivery; strict LCSC / EasyEDA built-in library sourcing (no hallucinated custom parts) | [`skills/easyeda-api/SKILL.md`](./skills/easyeda-api/SKILL.md), [`pcb-build-verification.md`](./skills/easyeda-api/references/pcb-build-verification.md), [`AGENTS.md`](./AGENTS.md) |
| **Context bloat & ad-hoc fault debugging** | Progressive-disclosure skill routing: keep global rules lean for unrelated tasks and load [`skills/troubleshooting-rules/SKILL.md`](./skills/troubleshooting-rules/SKILL.md) on demand for signal-path mapping, midpoint/branch isolation, autonomous tool checks before manual probing, state verification, and post-fix end-to-end re-testing | [`skills/troubleshooting-rules/SKILL.md`](./skills/troubleshooting-rules/SKILL.md), [`AGENTS.md`](./AGENTS.md) |

---

<details>
<summary><strong>Verified JLCPCB Stackup & Impedance Evidence Gallery (4 Reference Captures)</strong></summary>

- **4-Layer Default Stackup (`JLC04161H-3313`, 1.56 mm ±10%)**

  ![JLC04161H-3313 Stackup](./skills/easyeda-api/references/user-stackup-JLC04161H-3313.png)

- **4-Layer Single-Ended 50 Ω (`JLC04161H-3313`, L1 over L2: W1 = 5.9 mil)**

  ![JLC04161H-3313 50 ohm L1](./skills/easyeda-api/references/user-impedance-JLC04161H-3313-50ohm-L1.png)

- **4-Layer USB 90 Ω Differential (`JLC04161H-3313`, L1 over L2: W1 = 6.1 mil, S1 = 8 mil)**

  ![JLC04161H-3313 90 ohm diff](./skills/easyeda-api/references/user-impedance-JLC04161H-3313-90ohm.png)

- **2-Layer USB 90 Ω Differential (`JLC0216A`, L1 over L2: W1 = 29 mil, S1 = 8 mil)**

  ![JLC0216A 90 ohm diff](./skills/easyeda-api/references/user-impedance-JLC0216A-90ohm.png)

</details>

---

## Repository Layout

```text
easyeda-pro-production-skills/
├── README.md                                  # This document (English)
├── README.zh-CN.md                            # Chinese documentation
├── llms.txt                                   # Concise AI-agent entry index
├── AGENTS.md                                  # Portable drop-in Hardware/EDA guardrails
├── CONTRIBUTING.md                            # Contributor & evidence guidelines
├── LICENSE                                    # MIT License + upstream attributions
├── .claude-plugin/marketplace.json            # Claude Code plugin marketplace manifest
├── .github/workflows/ci.yml                   # Automated verification workflow
├── tools/
│   ├── easyeda-helper.mjs                     # Zero-dependency Node.js CLI (7 subcommands)
│   └── verify-repo.mjs                        # CI & pre-PR self-verification script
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
    ├── easyeda-schematic-net-fanout/          # Module-box schematic placement & net-fanout workflow
    │   ├── SKILL.md                           # Hardened with coordinate units, pitfalls & SMT checks
    │   └── references/
    └── troubleshooting-rules/                 # On-demand universal hardware/embedded fault-isolation rules
        └── SKILL.md                           # Signal mapping, midpoint checks, tool-first debug, post-fix rerun
```

> **Companion Requirement for `.eprj3` Authoring:** `skills/easyeda-eprj3` requires the unmodified upstream format specification repo [`easyeda/easyeda-pro-format-skill`](https://github.com/easyeda/easyeda-pro-format-skill) to be installed alongside it (omitted here to avoid duplicating 1,400+ unchanged upstream schema files).

---

## Quick Start

### 1. Install skills & bridge dependencies

**Option A — `skills.sh` CLI (recommended):**

```bash
npx skills add c123178/easyeda-pro-production-skills
```

**Option B — Manual clone (for full CLI + bridge server setup):**

```bash
git clone https://github.com/c123178/easyeda-pro-production-skills.git
cd easyeda-pro-production-skills

# Install Node.js dependencies for the EasyEDA WebSocket bridge server
cd skills/easyeda-api
npm install
cd ../..

# Run local self-verification
node tools/verify-repo.mjs
```

Install the official [`run-api-gateway`](https://jlc-ext.com/item/oshwhub/run-api-gateway) extension inside EasyEDA Pro Desktop.

For manual agent wiring, copy or symlink `skills/*` into `~/.claude/skills/` (Claude Code), `~/.codex/skills/` (OpenAI Codex), or your Antigravity / Cursor / OpenCode skill directory, and optionally drop [`AGENTS.md`](./AGENTS.md) into your hardware workspace root.

### 2. Run `tools/easyeda-helper.mjs` (Zero Dependencies, Node.js 18+)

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
node tools/easyeda-helper.mjs eprj3-info ./skills/easyeda-eprj3/examples/blink

# 7. Import a netlist into the active schematic
node tools/easyeda-helper.mjs import-netlist --window <windowId> --type EasyEDA --file ./netlist.enet
```

<details>
<summary><strong>Sample Output: <code>node tools/easyeda-helper.mjs eprj3-info skills/easyeda-eprj3/examples/blink</code></strong></summary>

```json
{
  "ok": true,
  "kind": "project-directory",
  "path": ".../skills/easyeda-eprj3/examples/blink",
  "indexFile": "blink.eprj3",
  "indexKeys": [
    "name",
    "owner_uuid",
    "creator_uuid",
    "created_at",
    "updated_at",
    "modifier_uuid",
    "content",
    "archive",
    "cbb_project",
    "thumb",
    "ticket",
    "g_ticket",
    "boards",
    "block_symbol_attrs_groups",
    "default_sheet",
    "branch_uuid",
    "pcb_count",
    "format",
    "profile",
    "config"
  ],
  "schematics": ["sch/Schematic1/P1.esch2"],
  "pcbs": ["pcb/PCB1.epcb2"],
  "panels": [],
  "configs": ["sch/Schematic1/Schematic1.ecfg"]
}
```

</details>

**Optional Environment Variables:**
- `EASYEDA_BRIDGE_SERVER` — Override path to `bridge-server.mjs` (auto-resolves `skills/easyeda-api/scripts/bridge-server.mjs` by default).
- `EASYEDA_TMP_DIR` — Override directory for snapshot JSON outputs (defaults to `os.tmpdir()`).

---

## Contributing & Upstream Attribution

See [CONTRIBUTING.md](./CONTRIBUTING.md) and run `node tools/verify-repo.mjs` before opening a PR.

Released under the [MIT License](./LICENSE).

This repository builds upon and extends the following upstream open-source projects (whose original licenses and companion documentation are preserved):
- [`easyeda/easyeda-api-skill`](https://github.com/easyeda/easyeda-api-skill) (JLCEDA, MIT)
- [`easyeda/easyeda-eprj3-skill`](https://github.com/easyeda/easyeda-eprj3-skill) (MIT)
- [`easyeda/easyeda-enhanced-schematic-skill`](https://github.com/easyeda/easyeda-enhanced-schematic-skill) (MIT)
- Companion spec referenced by `easyeda-eprj3`: [`easyeda/easyeda-pro-format-skill`](https://github.com/easyeda/easyeda-pro-format-skill)
