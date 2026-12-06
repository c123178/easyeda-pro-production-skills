# EasyEDA Pro 实战增强技能包（嘉立创EDA专业版）

[![CI](https://github.com/c123178/easyeda-pro-production-skills/actions/workflows/ci.yml/badge.svg)](https://github.com/c123178/easyeda-pro-production-skills/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/c123178/easyeda-pro-production-skills)](https://github.com/c123178/easyeda-pro-production-skills/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-339933.svg)](https://nodejs.org/)
[![Agent Skills: 4](https://img.shields.io/badge/Agent%20Skills-4-purple.svg)](#目录结构)
[![CLI: Zero Dependencies](https://img.shields.io/badge/CLI-Zero%20Dependencies-orange.svg)](./tools/easyeda-helper.mjs)

[English](./README.md) | [简体中文](./README.zh-CN.md) | [AI 快速索引 (`llms.txt`)](./llms.txt) | [即插即用硬件规则 (`AGENTS.md`)](./AGENTS.md) | [贡献指南](./CONTRIBUTING.md)

面向 **Claude Code**、**OpenAI Codex**、**Antigravity**、**Cursor**、**OpenCode** 等 AI 编程助手的**嘉立创EDA专业版（EasyEDA Pro）量产级实战技能集**，包含经实际制板与调板迭代沉淀的工程规范、**嘉立创 SMT 实时选型与叠层/阻抗证据包**，以及**零依赖 Node.js 辅助 CLI（`tools/easyeda-helper.mjs`）**。

---

## 一键安装

```bash
# 通过 skills.sh CLI 一键安装全部 4 个实战技能
npx skills add c123178/easyeda-pro-production-skills

# 或仅针对特定助手安装单个技能
npx skills add c123178/easyeda-pro-production-skills --skill easyeda-api -a claude-code
```

---

## 整体架构

```mermaid
flowchart LR
  Agent["AI 编程助手<br/>(Claude Code / Codex / Antigravity / Cursor)"]
  CLI["tools/easyeda-helper.mjs<br/>status | exec | snapshot | diff | health | eprj3-info | import-netlist"]
  Bridge["桥接服务 Bridge Server (Node.js)<br/>HTTP/WS 127.0.0.1:49620-49629"]
  Client["嘉立创EDA专业版客户端<br/>(run-api-gateway 扩展)"]
  Eprj3["skills/easyeda-eprj3<br/>离线 .eprj3 JSON-Lines 脚本"]

  Agent <-->|"CLI / JSON"| CLI
  CLI <-->|"HTTP /health, /eda-windows, /execute"| Bridge
  Bridge <-->|"WebSocket"| Client
  Agent -->|"离线工程生成"| Eprj3
```

---

## 相比官方原版 Skill 解决了哪些真实痛点

官方 Skill 提供了基础 API 文档与脚手架，但在真实多板迭代中，AI 助手常常会遇到多窗口误操作、静默改坏器件、库存/换料费踩坑、阻抗瞎猜、自动布线几何瑕疵以及“DRC=0 但实际未连通”等问题。本仓库把这些实战踩坑全部沉淀为可执行工具与硬性检查清单：

| 常见 AI 画板翻车场景 | 本仓库提供的工程化解决方案 | 所在位置 |
|---|---|---|
| **多窗口写错工程** | 每次动态扫描 `49620–49629` 并校验 `service === "easyeda-bridge"`，显式传入 `--window <id>` 并在写操作前核对 `dmt_Project.getCurrentProjectInfo()` 工程 UUID | [`tools/easyeda-helper.mjs`](./tools/easyeda-helper.mjs) (`status`, `exec`)、[`skills/easyeda-api/SKILL.md`](./skills/easyeda-api/SKILL.md) |
| **脚本修改引发静默回归** | 单次 RPC 采集修改前 PCB 基线快照（`snapshot`）并输出修改后结构化对比（`diff`：新增/删除器件、坐标/旋转/层/锁定/LCSC 编号变化与图元计数差） | [`tools/easyeda-helper.mjs`](./tools/easyeda-helper.mjs) (`snapshot`, `diff`) |
| **程序改线后连接缓存未刷新 / 假“DRC=0”** | 强制执行“保存 → 关闭重开 → 重建受影响铺铜 → 原生 `pcb_Drc.check(true, true, true)`”闭环，配套单次 RPC 交付前体检 `health`（BOM 汇总、按网络**最窄瓶颈线宽 `minWidthMil`** 估算 IPC-2221 载流、单焊盘/无走线网络、同层过近提示）与真实 Gerber 解析核验 | [`tools/easyeda-helper.mjs`](./tools/easyeda-helper.mjs) (`health`)、[`pcb-build-verification.md`](./skills/easyeda-api/references/pcb-build-verification.md) |
| **BOM 选出无货料、非 SMT 料、高换料费料或坏 UUID 卡死** | 免登录实时查询嘉立创公共 SMT 库存接口 `POST https://jlcpcb.com/api/overseas-pcb-order/v1/shoppingCart/smtGood/selectSmtComponentList`（读取 `stockCount`、`canPresaleNumber`、`base`/`preferredComponentFlag` 免换料费属性及阶梯价），并附 4 条实测避坑（客户端本地筛 `preferredComponentFlag`、搜基础库电容不加 `"16V"`、MΩ 电阻带 `"Ω"`、`getByLcscIds` 每批 3–4 个且放置前用 `lib_Device.get` 拦截如 `C96123` 等坏 UUID） | [`skills/easyeda-api/SKILL.md`](./skills/easyeda-api/SKILL.md)、[`skills/easyeda-eprj3/SKILL.md`](./skills/easyeda-eprj3/SKILL.md)、[`skills/easyeda-schematic-net-fanout/SKILL.md`](./skills/easyeda-schematic-net-fanout/SKILL.md)、[`AGENTS.md`](./AGENTS.md) |
| **叠层与控阻抗凭经验估算** | 内置嘉立创官方叠层与阻抗计算证据包：两层 `JLC0216A`（USB 90 Ω 差分 W=29 mil / S=8 mil）、四层 `JLC04161H-3313`（50 Ω W=5.9 mil；90 Ω 差分 W=6.1 mil / S=8 mil）、四层 `JLC04161H-7628`（50 Ω W=13.8 mil，官方正算 49.957 Ω + JSON 证据 + `tools.jlc.com` WebSocket 编程查询法），并设硬门槛：板厂参数未确认前暂缓控阻抗网络布线 | [`skills/easyeda-api/SKILL.md`](./skills/easyeda-api/SKILL.md)、[`jlc-7628-50ohm-L1.md`](./skills/easyeda-api/references/jlc-7628-50ohm-L1.md)、[`jlc-7628-50ohm-evidence.json`](./skills/easyeda-api/references/jlc-7628-50ohm-evidence.json) |
| **自动布线几何瑕疵与 DFM 隐患** | Freerouting DSN/SES 受约束布线与关键网保护流程；全板精确 45°/圆弧转角与零长度/错位端点清理；**同一线路保持统一线宽（禁止中途缩颈挤过焊盘）**；**阻容感（R/C/L）本体下方首层禁走线/禁打孔**；晶振布局与真实 `NO_POURS` 禁铺铜区（不误设 `NO_WIRES`/`NO_COMPONENTS`）；交付前默认全板加泪滴并复查 DRC；严禁自建符号/封装，100% 来源立创商城或自带库 | [`skills/easyeda-api/SKILL.md`](./skills/easyeda-api/SKILL.md)、[`pcb-build-verification.md`](./skills/easyeda-api/references/pcb-build-verification.md)、[`AGENTS.md`](./AGENTS.md) |
| **无关对话平添上下文 / 排障步骤零散** | 渐进披露（Progressive Disclosure）路由：平时精简全局上下文，仅在排障/故障定位时按需加载 [`skills/troubleshooting-rules/SKILL.md`](./skills/troubleshooting-rules/SKILL.md)（先查链路、二分隔离、工具优先自查、状态先核实再解读、修后端到端复测与安全边界） | [`skills/troubleshooting-rules/SKILL.md`](./skills/troubleshooting-rules/SKILL.md)、[`AGENTS.md`](./AGENTS.md) |

---

<details>
<summary><strong>已核验的嘉立创叠层与阻抗计算截图证据（4 张实测参考图）</strong></summary>

- **四层默认叠层（`JLC04161H-3313`，1.56 mm ±10%）**

  ![JLC04161H-3313 Stackup](./skills/easyeda-api/references/user-stackup-JLC04161H-3313.png)

- **四层单端 50 Ω（`JLC04161H-3313`，L1 参考 L2：W1 = 5.9 mil）**

  ![JLC04161H-3313 50 ohm L1](./skills/easyeda-api/references/user-impedance-JLC04161H-3313-50ohm-L1.png)

- **四层 USB 90 Ω 差分（`JLC04161H-3313`，L1 参考 L2：W1 = 6.1 mil，S1 = 8 mil）**

  ![JLC04161H-3313 90 ohm diff](./skills/easyeda-api/references/user-impedance-JLC04161H-3313-90ohm.png)

- **两层 USB 90 Ω 差分（`JLC0216A`，L1 参考 L2：W1 = 29 mil，S1 = 8 mil）**

  ![JLC0216A 90 ohm diff](./skills/easyeda-api/references/user-impedance-JLC0216A-90ohm.png)

</details>

---

## 目录结构

```text
easyeda-pro-production-skills/
├── README.md                                  # 英文主文档
├── README.zh-CN.md                            # 中文文档（本文件）
├── llms.txt                                   # 面向 AI 助手的精简索引
├── AGENTS.md                                  # 可直接复用的硬件/EDA AI 规则模板
├── CONTRIBUTING.md                            # 贡献与证据提交指南
├── LICENSE                                    # MIT 协议与上游致谢
├── .claude-plugin/marketplace.json            # Claude Code 插件清单
├── .github/workflows/ci.yml                   # GitHub Actions 自动校验工作流
├── tools/
│   ├── easyeda-helper.mjs                     # 零依赖 Node.js 辅助 CLI（7 个子命令）
│   └── verify-repo.mjs                        # 仓库结构、链接与 CLI 自检脚本
└── skills/
    ├── easyeda-api/                           # 嘉立创EDA在线桥接 API + 量产经验全集
    │   ├── SKILL.md                           # 939 行实战增强技能文档
    │   ├── scripts/bridge-server.mjs          # 官方 HTTP/WS 桥接服务（49620-49629）
    │   ├── references/
    │   │   ├── pcb-build-verification.md      # PCB 制作、SES 导回、DRC 与 Gerber 核验细则
    │   │   ├── jlc-7628-50ohm-L1.md           # JLC04161H-7628 50Ω 叠层与官方求解器查询法
    │   │   ├── jlc-7628-50ohm-evidence.json   # 官方阻抗计算原始参数与返回证据
    │   │   ├── user-stackup-JLC04161H-3313.png
    │   │   ├── user-impedance-JLC04161H-3313-50ohm-L1.png
    │   │   ├── user-impedance-JLC04161H-3313-90ohm.png
    │   │   ├── user-impedance-JLC0216A-90ohm.png
    │   │   └── (120+ 类、62 枚举、70 接口完整文档)
    │   ├── format/, guide/, user-guide/       # 文档源码格式规范与扩展开发指南
    │   └── package.json
    ├── easyeda-eprj3/                         # 离线目录式 .eprj3 工程生成与校验（含选型/DFM硬规则）
    ├── easyeda-schematic-net-fanout/          # 模块化原理图布局与引脚网络扇出工作流
    └── troubleshooting-rules/                 # 通用排障操作要求（仅故障定位/调试时按需加载）
        └── SKILL.md                           # 链路梳理、二分隔离、工具优先、状态核实与修后复测
```

> **离线 `.eprj3` 配套依赖说明**：使用 `skills/easyeda-eprj3` 时需同步安装官方未修改格式规范仓库 [`easyeda/easyeda-pro-format-skill`](https://github.com/easyeda/easyeda-pro-format-skill)（本仓库不重复拷贝其 1400+ 上游 Schema 文件）。

---

## 快速开始

### 1. 安装技能与桥接依赖

**方式 A — `skills.sh` 一键安装（推荐）：**

```bash
npx skills add c123178/easyeda-pro-production-skills
```

**方式 B — 手动克隆（如需直接运行 CLI 与本地桥接服务）：**

```bash
git clone https://github.com/c123178/easyeda-pro-production-skills.git
cd easyeda-pro-production-skills

cd skills/easyeda-api
npm install
cd ../..

# 运行仓库自检
node tools/verify-repo.mjs
```

在嘉立创EDA专业版客户端中安装并启用官方扩展 [`run-api-gateway`](https://jlc-ext.com/item/oshwhub/run-api-gateway)。

如需手动接入助手，可将 `skills/` 下的 4 个目录复制或软链接到 `~/.claude/skills/`（Claude Code）、`~/.codex/skills/`（OpenAI Codex）或 Antigravity / Cursor / OpenCode 的技能目录，并可按需把根目录 [`AGENTS.md`](./AGENTS.md) 复制到你的硬件工程根目录。

### 2. 使用 `tools/easyeda-helper.mjs`（零外部依赖，需 Node.js 18+）

```bash
# 1. 扫描（或在未启动时后台拉起）桥接服务，并列出所有已连接窗口及其工程 UUID
node tools/easyeda-helper.mjs status

# 2. 修改 PCB 前采集只读基线快照
node tools/easyeda-helper.mjs snapshot --window <windowId>

# 3. 显式指定窗口执行任意 eda.* API 代码
node tools/easyeda-helper.mjs exec --window <windowId> --code "return await eda.dmt_Project.getCurrentProjectInfo();"

# 4. 修改后对比基线快照，防止误改无关器件
node tools/easyeda-helper.mjs diff --window <windowId> --baseline <snapshot.json>

# 5. 单次 RPC 执行交付前体检（BOM、原生 DRC、最窄瓶颈线宽 IPC-2221 载流、间距提醒）
node tools/easyeda-helper.mjs health --window <windowId> --min-clearance-mil 40

# 6. 离线检查 .eprj3 目录或 .esch2/.epcb2 文件结构
node tools/easyeda-helper.mjs eprj3-info ./skills/easyeda-eprj3/examples/blink

# 7. 向当前原理图导入网表
node tools/easyeda-helper.mjs import-netlist --window <windowId> --type EasyEDA --file ./netlist.enet
```

<details>
<summary><strong>命令输出示例：<code>node tools/easyeda-helper.mjs eprj3-info skills/easyeda-eprj3/examples/blink</code></strong></summary>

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

**可选环境变量：**
- `EASYEDA_BRIDGE_SERVER`：覆盖 `bridge-server.mjs` 路径（默认自动定位本仓库 `skills/easyeda-api/scripts/bridge-server.mjs`）。
- `EASYEDA_TMP_DIR`：覆盖快照与临时文件输出目录（默认使用系统 `os.tmpdir()`）。

---

## 贡献与上游致谢

欢迎参考 [CONTRIBUTING.md](./CONTRIBUTING.md) 提交贡献，提交 PR 前请运行 `node tools/verify-repo.mjs`。

本项目基于 [MIT License](./LICENSE) 开源，扩展自以下上游项目并保留原始协议与致谢：
- [`easyeda/easyeda-api-skill`](https://github.com/easyeda/easyeda-api-skill)（JLCEDA，MIT）
- [`easyeda/easyeda-eprj3-skill`](https://github.com/easyeda/easyeda-eprj3-skill)（MIT）
- [`easyeda/easyeda-enhanced-schematic-skill`](https://github.com/easyeda/easyeda-enhanced-schematic-skill)（MIT）
- 配套格式规范：[`easyeda/easyeda-pro-format-skill`](https://github.com/easyeda/easyeda-pro-format-skill)
