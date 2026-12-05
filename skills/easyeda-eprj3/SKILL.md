---
name: easyeda-eprj3
description: Create and edit EasyEDA Pro folder-based .eprj3 PCB projects. Use this skill whenever the user wants to author a schematic/PCB in EasyEDA Pro offline-client format from AI prompts, build symbols/footprints/devices, or run validation. Drives the Node.js scripts under scripts/. REQUIRES the companion easyeda-pro-format-skill repo (https://github.com/easyeda/easyeda-pro-format-skill) to be installed and read — both skills are mandatory before generating any eprj3 file.
---

# EasyEDA Pro eprj3 Project Skill

## 用户工程管理规则

- 修改已有项目时，直接编辑原 `.eprj3` 工程目录，保留工程名称和标识，不运行 `init.js` 重新建工程。
- 不得因为修改、修复、验证或交付而复制工程或另建“完成版”“交付版”“最终版”等版本工程；在嘉立创EDA中继续使用原工程，不通过重复导入产生新工程。
- 一个项目最多保留 2 个工程；已有 2 个或更多工程时，不再新增工程。现有多余工程只有用户明确要求整理时才处理。
- 版本收敛：用户要求交付或完成设计时，只保留一个最终版本。候选版、`pre_*`、`*_backup`、临时快照和重复输出目录只能放在临时目录，并在交付前清理；项目目录和交付压缩包不得保留多个 PCB/工程版本。
- 选项处理：用户未另行指定时，各设计、工艺、层叠、规则和验证选项均采用技能标注的推荐项；只有推荐项不满足尺寸、器件、板厂或电气约束时，才说明原因并选择次优项。

## PCB 量产与 EasyEDA API 规则

以下规则与 `easyeda-api` 技能保持一致，适用于本技能生成或修改的 PCB：

- 每次调用 EasyEDA API 前扫描 49620–49629 的 `/health`，确认 `service: "easyeda-bridge"`、`edaConnected`，再读取 `/eda-windows`；多窗口时逐一用显式 `windowId` 核对项目 UUID，后续 `/execute` 也必须显式传入该窗口。
- 修改前保存只读源快照；修改后必须保存、重开文档、重新铺铜，再核对真实网表和原生 DRC。截图、手填网络名、离线格式验证都不能单独证明电气连接。
- PCB 坐标单位为 mil（1 unit = 1 mil）；原理图坐标为 10 mil 网格单位。调用 API 前核对文档类型、方法签名、枚举和单位；修改图元使用异步 `toAsync() → setState_*() → done()` 模式。
- 先检查板框、器件实体、courtyard、焊盘可达性、装配高度和边缘间距，再布线；同面器件实体不得重叠，手焊板相邻器件尽量留至少 1 mm，不能删除外形或 3D 模型来掩盖机械冲突。
- 焊盘入口提前规划，避免在焊盘前一小段突然 90° 转弯；优先用足够长度的 45° 转角或圆弧，中心线端点必须精确相接。不得用圆头相交、极短残段或零长度线段伪造连接。
- 布线前识别阻抗控制网络。缺少板厂叠层、参考层、铜厚、介质参数和目标阻抗时，相关网络保持未布，不得用默认线宽/间距或自动布线器代替；参数齐全后记录实际叠层、线宽、边缘间距、参考层和目标公差。两层 JLC0216A 的 USB 90 Ω差分参考值为 L1/L2、W=29 mil、S=8 mil；四层默认采用 JLC04161H-7628（1.59 mm，90 Ω差分参考 W≈9.7 mil / S=6 mil，50 Ω单端 W=13.8 mil）；四层 JLC04161H-3313 仅在实际采用该叠层时使用 W=6.1 mil、S=8 mil，不得混用。
- 晶振与负载电容应靠近对应芯片组成最小回路，信号线短、同层、无长支路和残桩；避免 90° 直角。晶振实体、两只负载电容和振荡走线区域在相关铜层使用真实 `NO_POURS` 禁铺铜区，重铺铜后确认禁区和接地回路仍正确。
- 同层、同网络、相同线宽的串联线段必须在中心线端点精确相接；不得依赖圆头边缘相交、搭接、极短残段或零长度线段伪造连接。真实 T 形分支、焊盘接入和过孔接入要单独保留并核对。
- 对自动生成、裁剪、合并或移动过的走线，检查单个折线内部以及不同图元拼接处的直角、锐角、错位端点、回折和线宽突变；连续转角优先重建为足够长度的 45° 线段或圆弧。全板及重复通道都要检查，不能只修截图中的一处。
- 检查相邻网络的实际铜线、焊盘、过孔、孔和铜皮间距；网络名称、差分规则或 DRC 通过不能单独证明几何和阻抗合格。对差分/阻抗网络保持同层、同宽、稳定间距和连续参考面，换层时核对回流路径与接地过孔。
- 量产门槛是保存重开后的真实原生 DRC 通过、原理图与 PCB 网表一致、关键网络完整连通、无零长度/退化线段、无不同网络同层交叉，并复核 Gerber/铜皮、机械间距、阻抗网络和代表性放大区域；不能以“DRC 未报错”替代机械、阻抗或接头几何检查。
- **同一线路线宽保持一致，禁止中途线宽突变（用户要求，2026-12-02）**：单条线路/支路全程维持统一线宽，遇旁边焊盘阻挡优先绕路或换层，不得在中途缩颈挤过焊盘再变粗；干线/支线切换线宽仅允许在焊盘或过孔节点处发生。
- **电容、电阻、电感（R/C/L）下方首层禁止走线（用户要求，2026-12-02）**：阻容感本体两焊盘正下方的器件所在表层（首层/同侧表层）禁止走线或放过孔，穿行必须绕开或换层。
- **选型与库来源硬规则（用户要求，2026-12-02，覆盖本技能的脚本自建流程）**：器件优先低成本常用料（立创基础库/现货通用料）；所有符号、封装与器件**只能从立创商城或嘉立创EDA自带库导入，严格禁止新建元器件**（不得调用 `generate-symbol.js` / `generate-footprint.js` 为项目自建新器件，找不到现成库料时停下向用户说明并确认）；按实际需求精简电路，**不要防御性地堆砌非必要保护器件**（TVS/ESD/保险丝/防反接/冗余钳位等）。
- **选型前必查嘉立创 SMT 实时库存、预售余量与免换料费属性（用户要求，2026-12-02）**：本用户**无私有库存和个人备料**，锁料前必须先查嘉立创公共 SMT 库存（公开接口 `POST https://jlcpcb.com/api/overseas-pcb-order/v1/shoppingCart/smtGood/selectSmtComponentList` 读取 `stockCount`、`canPresaleNumber`、`componentLibraryType`=`base`/`expand`、`preferredComponentFlag` 及 `componentPrices`，或在用户已登录的 `https://www.jlc-smt.com/` 核对国内价，严禁自动过滑块）。优先选现货充足的基础库/优选免换料费料号，贴片阻容尽量 100% 合并基础库，避开 0 库存、非 SMT、`C99000xxxx` 占位号和高换料费冷门料，直插接插件默认建议手焊/DNP；接口不按 `preferredComponentFlag` 服务端过滤需本地筛选，搜基础库电容少加 `"16V"`、搜 MΩ 电阻带 `"Ω"`，并在 BOM 中标明实时库存/预售余量与收费扩展料种数。

This skill teaches any coding agent to author **EasyEDA Pro** (嘉立创EDA专业版) projects in the folder-based `.eprj3` format. The format spec is documented in [`docs/format-reference.md`](docs/format-reference.md).

## Mandatory prerequisite — easyeda-pro-format-skill (STRONG CONSTRAINT)

The **easyeda-pro-format-skill** repo at https://github.com/easyeda/easyeda-pro-format-skill is a **required companion skill**, not optional reference material. **You MUST NOT generate, edit, or validate any `.eprj3` file based on this skill alone.**

Before running ANY script in the Standard workflow (including `init.js`), you MUST:

1. **Install** the repo if not already present. Check these locations, in order:
   - `c:\Users\easyeda\.claude\skills\easyeda-pro-format-skill\` (default skill directory)
   - Any path registered under the `easyeda-pro-format-skill` name in the environment
   - Otherwise clone it: `git clone https://github.com/easyeda/easyeda-pro-format-skill <target-dir>`
2. **Read** the repo before authoring anything:
   - `SKILL.md` (top-level instructions)
   - `schemas/*.json` — JSON Schemas for every record type
   - `primitives/*.md` — per-record field tables
   - `examples/` — real record samples (`SCH_PAGE`, `PCB`, …)

**Why:** this skill's scripts encode a subset of the format. The companion repo is the authoritative, machine-checkable spec (per-record field tables, real client samples, JSON Schemas). Where this skill's docs, a schema, and a real record disagree, **the real record wins**. The official example project (https://github.com/easyeda/easyeda-pro-eprj3-format) remains ground truth for record shapes.

**Hard rule:** if the companion repo cannot be found or cloned (no network, restricted environment), STOP and tell the user it must be installed before any eprj3 authoring proceeds. Do not guess record shapes from memory or from this skill's docs alone.

## When to invoke

Trigger this skill when the user wants any of the following:

- Create a new `.eprj3` project (schematic + PCB) from scratch.
- Generate symbols / footprints / devices and place them on a sheet or the PCB.
- Draw wires, net labels, power symbols, net ports, free text, graphic shapes, vias, copper pours, or copper tracks.
- Validate the format of an existing `.eprj3` directory.
- Open the resulting project in the EasyEDA Pro (or LCEDA Pro / 嘉立创EDA专业版) offline client.

KiCad → eprj3 conversion is out of scope for this skill — it lives in the separate **kicad-to-easyeda-eprj3** project. Do not invoke this skill for it.

Do not invoke it for the legacy single-file `.eprj`/`.eprj2` SQLite format, or for `.elibz2` library archives — neither is supported.

## Required user inputs

For a new project, resolve the following inputs before writing files. For edits, reuse the existing project's path, name, and requirements; ask only for missing information needed for the change.

1. **Project storage path** (absolute, must be writable, no existing `.eprj3` there).
2. **Project name** (defaults to the folder basename).
3. **Schematic requirements** — components, pin numbers/names, nets, power symbols, sheet count.
4. **PCB requirements** — board outline size, component placement, which pads join which net, tracks.
5. **Component library** — **(HARD OVERRIDE 2026-12-02: NO custom part creation)** import symbols/footprints/devices strictly from LCSC (立创商城) or EasyEDA built-in libraries. Do **not** generate custom symbols/footprints for project components; if no ready-made part fits, stop and inform the user.

Always confirm the resolved path/name before running `init.js`.

## Standard workflow

**Path note:** every `node scripts/...` invocation below is relative to **this skill's repository root** (the directory containing SKILL.md) — not the user's project directory. `cd` into the skill directory or use absolute paths. The `docs/` links are relative to the same directory.

All coordinates are **mil** unless a script's help says otherwise.

```
0.  MANDATORY GATE — install & read easyeda-pro-format-skill first
    (see "Mandatory prerequisite" above; do NOT proceed to step 1 until done).
    Locate/verify the repo path now and keep it for the rest of the session —
    the audit tool needs it later:
      node scripts/tools/audit-format.js --format-skill <path-to-easyeda-pro-format-skill>
1.  Resolve paths & project name                    (AskUserQuestion)
2.  NEW PROJECT ONLY (skip for edits to an existing project):
    node scripts/init.js --dir <dir> --name <name>
    [--schematic Schematic1] [--sheet P1] [--pcb PCB1] [--panel Panel1]
    [--board-w 4000] [--board-h 3000]          (board outline size, mil)
3.  Pick library entries — check the preset templates first:
      node scripts/load-library.js list             (presets; add --dir to also list project staging)
    Place a preset directly (resolved first on every placement), e.g.:
      node scripts/add-symbol.js ... --symbol RES --footprint R0603
      node scripts/add-symbol.js ... --symbol VCC             (power flag)
      node scripts/add-symbol.js ... --symbol PORT_IN         (net port)
      node scripts/add-footprint.js ... --symbol RES --footprint R0603
    No preset fits? **STOP for real project components** — per the 2026-12-02 hard rule above, do NOT call `generate-symbol.js` or `generate-footprint.js` to invent custom parts; import from LCSC or EasyEDA built-in libraries, or ask the user. Power/port flags below remain allowed:
      node scripts/generate-symbol.js from-pins --dir <dir> --name <sym>
           [--designator R] [--pins "1:A;2:B" | "1:A:x:y:rot;..."] [--pitch 10]   (disallowed for real components)
      node scripts/generate-footprint.js from-pads --dir <dir> --name <fp>
           [--pads "1:x:y:w:h[:holeD];..."] [--outline "R,x,y,w,h"] [--silk "rect,x1,y1,x2,y2;..."]   (disallowed for real components)
      node scripts/load-library.js power --dir <dir> --net VCC [--style up|down]
      node scripts/load-library.js port  --dir <dir> --net SIG [--name <entry>]
4.  node scripts/add-symbol.js --dir <dir> --sch <s> --sheet <p>
    --symbol <entry> [--footprint <fp>] --x <mil> --y <mil>
    [--rotation 0|90|180|270] [--refdes R1] [--name <device title>]
    (unified placement, dispatched by entry kind: symbol -> component block,
     power -> power flag, port -> net port, special -> DIFF_PAIR/SHORT flag)
    (choose every x/y per "Schematic layout & wiring rules" below:
     partition into titled module blocks first, wire = visible, labels = last resort)
5.  node scripts/add-wire.js --dir <dir> --sch <s> --sheet <p>
    --segs "x1,y1,x2,y2;..." [--net SIG]
6.  node scripts/add-netlabel.js --dir <dir> --sch <s> --sheet <p> --net SIG --at x,y
7.  node scripts/add-text.js --dir <dir> --sch <s> --sheet <p>
    --value "text" --x .. --y .. [--size N] [--rotation N]
    node scripts/add-shape.js <rect|poly|circle|ellipse|arc|bezier> --dir <dir>
    --sch <s> --sheet <p> <shape options>                    (annotation graphics)
8.  node scripts/set-refdes.js renumber --dir <dir> --sch <s> --sheet <p> --prefix R
    (or: set --designator R1 --value R5)
9.  node scripts/add-footprint.js --dir <dir> --pcb <pcb>
    --symbol <entry> --footprint <fp> --x <mil> --y <mil>
    [--angle 0] [--refdes R1] [--nets "1:VCC,2:GND"]
10. node scripts/add-track.js --dir <dir> --pcb <pcb> --net SIG --x1 .. --y1 .. --x2 .. --y2 ..
    [--layer 1] [--width 10]
    node scripts/add-via.js  --dir <dir> --pcb <pcb> --x .. --y .. [--net SIG]
    node scripts/add-pcb-shape.js <rect|poly|circle|arc> --dir <dir> --pcb <pcb> ...
    node scripts/add-pcb-text.js --dir <dir> --pcb <pcb> --value "text" --x .. --y ..
    [--layer 1] [--size 60] [--origin 0-8]
    node scripts/add-pour.js <rect|poly> --dir <dir> --pcb <pcb> --net GND ...
    node scripts/add-fill.js <rect|poly> --dir <dir> --pcb <pcb> [--net N] ...
    node scripts/add-region.js <rect|poly> --dir <dir> --pcb <pcb>
    --prohibit "COMPONENT,TRACK" ...                        (keepout region)
11. node scripts/validate.js --dir <dir>            (always run this)
12. If validation reports errors, fix and re-run until clean.
13. node scripts/cleanup.js --dir <dir>             (remove <dir>/.tmp — run once validation passes)
14. node scripts/open.js open --dir <dir>           (launch the offline client)
```

Two library tiers: **preset templates** ship with the skill under `templates/library/{symbol,footprint}/` (committed with the skill, resolved FIRST on every placement) and **temp entries** generated during authoring under `<project>/.tmp/library/` (tooling metadata — the client never sees it). `load-library.js list` shows both tiers (`preset`/`tmp`), `show --name <entry>` dumps one, `remove --name <entry>` deletes a temp entry (presets are committed — not removable). Temp entry names must not shadow a preset name.

`generate-symbol.js` auto-layout mirrors the official example: two pin columns at x=±20, pin length 10, vertical pitch `--pitch` (default 10). Pin spec entries are all-auto (`num:name`) or all-explicit (`num:name:x:y:rot`, rot 0 = left column / 180 = right column — vertical columns have no real-client sample and are rejected); the body rect always derives from the actual pin geometry. `generate-footprint.js` pads take an optional 6th field — a drill diameter in mil switches the pad to through-hole (ROUND hole + ELLIPSE pad on the MULTI layer).

Steps 12–13 are a loop: run, fix, run, fix — until the validator reports `0 errors, 0 warnings`.

## Schematic layout & wiring rules

`validate.js` checks structure, not readability. When choosing coordinates, follow these rules — they are what makes an AI-authored schematic readable: signal flow left→right, components grouped into titled module blocks, connections shown as visible wires, net labels only as their intended shortcut.

### Partition into module blocks first

1. Before placing anything, split the design into functional blocks (Power Input, Decoupling, Core IC, Interface, LED Driver, …). Blocks stay **coarse**: one block = 3–10 related components; never isolate a single resistor, and put decoupling caps with the IC they decouple.
2. Lay blocks out **along signal flow**: power entry left or top, processing chain left→right, outputs right, ground/decoupling below their IC. Keep ≥150 mil gutters between blocks; labels and ports live in the gutters.
3. **Enclose every block** with a rectangle and a title — this is required, not optional:
   ```bash
   node scripts/add-shape.js rect --dir <dir> --sch Schematic1 --sheet P1 --x1 250 --y1 -350 --x2 550 --y2 -570
   node scripts/add-text.js --dir <dir> --sch Schematic1 --sheet P1 --x 255 --y -340 \
     --value "PWM FILTER — R14/C13, fc ≈ 1.6 kHz"
   ```
   Keep 60–80 mil margin between the box edge and the outermost stub; the title sits just above the top edge, left-aligned.

### Placement

- All sheet coordinates are mil with Y up. Put everything on the 10 mil grid: component origins on multiples of 100 (`--x 300 --y -400`), wire endpoints on multiples of 10. Aligned rows/columns: share one `y` across a chain, and use row pitch ≥200 mil so the Designator/Name labels (which sit ±25 mil around the origin) never collide.
- **Connectivity is exact coordinate equality** — a wire touches a pin only when the endpoint coincides with the pin tip. Compute tips from the entry (`load-library show --name <sym>`): a pin `(px, py, length L, rotation r)` has its tip at `(px − L·cos r, py − L·sin r)` relative to the component origin, then rotated CCW by the component's `--rotation`. Do not assume — RES/CAP/DIODE/LED presets use length 10 (tips `(X±30, Y)` at rotation 0, `(X, Y±30)` at 90) but IND uses length 3 (tips `X±17`), TEST_POINT connects at its origin. Power flags and ports connect at their origin point.
- Orientation: signal enters the left column and leaves the right (that is the preset/generator convention); rotate 180 only when the flow demands swapping. Series parts horizontal; pull-ups/pull-downs vertical toward the rail they attach to.

### Wiring — prefer visible copper over labels

For every pair of connected pins pick the **weakest** encoding that keeps the drawing clear:

| Situation | Encoding |
| --- | --- |
| Same block / nearby (a few hundred mil) | one straight or ≤2-bend **wire**, no label |
| Same sheet, far apart, or routing would cross other blocks | short **stub** (≥30 mil out of the pin) + `add-netlabel` at both ends |
| Across sheets | `PORT_IN/OUT/BI` or off-page connector |
| Power / ground rail | stub + power flag (`GND`, `VCC`, …) |

Hard rules:

- **Never label a pin directly, and never let labels replace wires between nearby pins.** A component whose every pin fans straight into net labels has an unreadable schematic — that is the anti-pattern to avoid.
- Orthogonal segments only (horizontal/vertical). If wires would cross, move components first; a crossing you cannot route around means the block layout is wrong, not the wiring.
- Net names: meaningful UPPERCASE (`SPI_CLK`, `LED_PWM`), never auto-style (`N$1`); one name per net everywhere.
- Worked example — RC low-pass inside its block (RES/CAP presets, tips ±30 mil; GND flag connects at its origin):
  ```bash
  node scripts/add-symbol.js ... --symbol RES --footprint R0603 --x 300 --y -400   # tips 270/330,-400
  node scripts/add-symbol.js ... --symbol CAP --footprint C0603 --x 400 --y -430 --rotation 90   # tips 400,-400/-460
  node scripts/add-wire.js ... --segs "330,-400,470,-400" --net PWM_OUT
      # one wire: R.right tip → through C.top tip (T-junction) → output label anchor
  node scripts/add-wire.js ... --segs "400,-460,400,-520"          # C.bottom stub down to GND flag
  node scripts/add-symbol.js ... --symbol GND --x 400 --y -520
  ```

Before running `validate.js`, self-check: every component sits inside a titled block, every wire endpoint equals a pin tip or another wire endpoint, no floating label, no unconnected stub.

### Launching the client — non-default install paths

The EasyEDA Pro / LCEDA Pro installer lets the user pick any directory. The documented Windows default locations are:

- `C:\Program Files\easyeda-pro\easyeda-pro.exe` (English brand)
- `C:\Program Files\lceda-pro\lceda-pro.exe` (Chinese brand)

On Windows the installer also supports `C:\Program Files (x86)\...` and the per-user `%LOCALAPPDATA%\Programs\...` layout — `open.js` probes those automatically. macOS and Linux install paths are not officially documented; the script probes the standard `Applications/` and `/usr/bin/` / `/opt/` locations but the user should pass `--client` or run `open.js set` once.

If the client is not in any of those locations, ask once and persist the path:

```bash
node scripts/open.js set --client "<absolute path to easyeda-pro.exe or lceda-pro.exe>" --dir <projectDir>
```

This writes `<projectDir>/.easyeda-pro-client.json`. Subsequent `open` / `where` / `install` commands pick it up.

If the user prefers a one-time override without saving, set `$EASYEDA_PRO_CLIENT` or pass `--client` on the command line.

## What every eprj3 project contains

```
<dir>/<name>.eprj3                       project index (pretty JSON, format:"folder")
<dir>/sch/<schematic>/<sheet>.esch2      sheet docs: frame SYMBOL + embedded SYMBOL/DEVICE docs + SCH_PAGE main
<dir>/sch/<schematic>/<schematic>.ecfg   4 records: DOCHEAD(META SCH)+META+RULE+RULE
<dir>/sch/<schematic>/<schematic>.evar   empty (variant data)
<dir>/pcb/<pcb>.epcb2                    PCB docs: embedded SYMBOL/FOOTPRINT/DEVICE docs + PCB main
<dir>/panel/<panel>.epan2                panel document — optional, only with init --panel
<dir>/.tmp/library/                      temp library entries (generation-time only; cleanup.js deletes it)
```

Preset library templates (always consulted first when placing) live in the skill repo at `templates/library/{symbol,footprint}/` — see [templates/README.md](templates/README.md) for the entry catalog.

Key format invariants (enforced by `validate.js`):

- A placed component embeds its SYMBOL/DEVICE docs in the same file; `Symbol`/`Device` attrs reference those doc uuids. PCB components additionally embed the FOOTPRINT doc.
- Power symbols and net ports are special devices: the COMPONENT carries `DeviceName: null` and the net lives in `Name` / `Global Net Name` ATTR records. Port symbol docs use META `docType: 19` (NetPort), power uses `docType: 18` (NetFlag).
- PCB named NET records sit after the empty NET (`["NET",""]`) and before the first PAD_NET.
- Tickets are unique within each document (not globally monotonic).
- Named wires carry a NET attr (client-generated unnamed wires omit it); every LINE references its WIRE via `lineGroup`. Every ATTR head carries an id the client links through `parentId`; every doc DOCHEAD carries the project `client` id.

## Script reference

All scripts accept `--help` and follow the convention `<script> [subcommand] [options]`.

| Script | Purpose |
| --- | --- |
| `scripts/init.js` | Create the project skeleton (index, schematic container, sheet, PCB). `--board-w/--board-h` size the board outline (mil, default 4000×3000); pass `--panel` to also create a panel document. |
| `scripts/generate-symbol.js` | Build a schematic SYMBOL from a pin list → temp entry `<dir>/.tmp/library/symbol/<name>.json`. |
| `scripts/generate-footprint.js` | Build a FOOTPRINT from a pad list (SMD, or through-hole with a drill diameter) → temp entry `<dir>/.tmp/library/footprint/<name>.json`. |
| `scripts/load-library.js` | Stage power flags / net ports as temp entries; inspect the two-tier library (`power`/`port`/`list`/`show`/`remove`). |
| `scripts/add-symbol.js` | Unified schematic placement — resolves the entry preset-first and dispatches by kind (symbol/power/port/special); pairs a symbol with a footprint entry and composes the DEVICE doc on the fly. |
| `scripts/add-wire.js` | Draw wires (WIRE + LINE records, optional net). |
| `scripts/add-netlabel.js` | Label the wire under a point with a net name. |
| `scripts/add-text.js` | Place free text on a sheet (TEXT record). |
| `scripts/add-pcb-text.js` | Place text on the PCB (STRING record). |
| `scripts/add-shape.js` | Draw schematic annotation graphics (`rect`/`poly`/`circle`/`ellipse`/`arc`/`bezier`). |
| `scripts/add-footprint.js` | Place a symbol+footprint pair on the PCB, wiring pads to nets (DEVICE doc composed on the fly). |
| `scripts/add-track.js` | Draw a copper track segment on the PCB. |
| `scripts/add-via.js` | Place a via on the PCB. |
| `scripts/add-pcb-shape.js` | Draw PCB graphics (`rect`/`poly`/`circle` → POLY, `arc` → ARC). |
| `scripts/add-pour.js` | Add a copper pour region (POUR record) to the PCB. |
| `scripts/add-fill.js` | Add a static copper fill (FILL record) to the PCB — SOLID style only. |
| `scripts/add-region.js` | Add a keepout/constraint region (REGION record) with `--prohibit "COMPONENT,TRACK"` style rules. |
| `scripts/set-refdes.js` | Rename or auto-renumber reference designators (`set`/`renumber`). |
| `scripts/validate.js` | Check format invariants; exit 1 on errors. |
| `scripts/cleanup.js` | Remove the project's temp staging area (`<dir>/.tmp/`) — run after validation passes. |
| `scripts/open.js` | Launch / locate / register the offline client (`open`/`where`/`set`/`install`). |

The lower-level helpers live in `scripts/lib/` (`eprj3.js`, `frame-a4.js`, `pcb-preamble.js`, `utils.js`). `scripts/tools/split-elibu.js` splits a real-client `.elibu` library export into preset template entries under `templates/library/` (maintainer tool for growing the preset catalog). `scripts/tools/audit-format.js` cross-checks every generated record against the easyeda-pro-format-skill JSON Schemas — run it after changing any record builder:

```bash
node scripts/tools/audit-format.js --format-skill <path-to-easyeda-pro-format-skill>
```

## Output style

- Show only the script invocations and the validator summary.
- Do not narrate the format spec, JSON structure, or "what eprj3 is" to the user unless they ask.
- Use Markdown link syntax for any file references: `[init.js](scripts/init.js)`.
- After step 13, summarize the result as a single line: `<name>.eprj3 at <dir> — N components, M wires, validated, opened in EasyEDA Pro.`

## Known limitations

- The generated files follow the official example byte-pattern closely, but full fidelity is only provable in the real client. If the client refuses to open a project, run `node scripts/validate.js --dir <dir>` first, then compare against [`examples/blink`](examples/blink) (a complete, validated sample project).
- `add-pour` writes the pour region record only — the client recomputes the filled copper (POURED records) when the project is opened. Pour/fill styles are restricted to SOLID, the only mode backed by a real client record. Differential-pair routing, hierarchical multi-sheet navigation, and simulation documents are not authored by these scripts — finish those in the EasyEDA Pro client.
- Sheet TEXT/shape and PCB STRING/VIA record bodies follow the real samples in the easyeda-pro-format-skill repo (`examples/SCH_PAGE`, `examples/PCB`); everything else mirrors official example records. Known schema-vs-example conflicts (e.g. numeric `groupId`, `pourType` object, POUR/FILL `path` nesting) are documented in `scripts/tools/audit-format.js` — real records win in every case.
- The two-tier library: preset templates (`templates/library/`, mostly split from a real-client `.elibu` export) are committed with the skill; temp entries (`<project>/.tmp/library/`) exist only while authoring and are removed by `cleanup.js` — the finished project contains no library metadata. Placing the `special` entries (`DIFF_PAIR`, `SHORT`) and the `A4`/`A3` drawing-frame symbols has not yet been verified against the real client.
