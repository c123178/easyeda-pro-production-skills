---
name: easyeda-api
description: >-
  EasyEDA Pro API skill for AI agents. Use when working with EasyEDA Pro EDA software,
  including PCB design, schematic editing, footprint/symbol management, and project operations.
  Supports live debugging in EasyEDA and EasyEDA extension development. Provides complete API
  reference (120+ classes, 62 enums, 70 interfaces), extension-development documentation, and a
  WebSocket bridge server to execute code in the running EasyEDA Pro client.
  Trigger on: "嘉立创EDA，启动！", "立创EDA，启动！", "EDA，启动！",
  "EasyEDA", "PCB", "schematic", "footprint", "Freerouting", "Specctra DSN/SES", "EDA", "circuit board",
  "嘉立创EDA", "原理图", "PCB设计".
  **IMPORTANT**: 嘉立创EDA's English name is **EasyEDA**. They are the SAME product.
  Never use other transliterations like "EasyEDA Pro" (unless specifically versioned), "EASYEDA", "easyeda", etc. Always use "EasyEDA" for English references and "嘉立创EDA" for Chinese references.
license: MIT
compatibility: Requires Node.js 18+, EasyEDA Pro desktop client with extension support
metadata:
  author: JLCEDA
  version: "1.1.36"
  openclaw:
    requires:
      bins:
        - node
      env:
        - CLAUDE_SKILL_DIR
---

# EasyEDA Pro API Skill

## 用户工程管理规则

- 修改嘉立创EDA项目时，直接在原工程中编辑并保存；先定位已有工程，沿用原工程的名称和 UUID。
- 不得因为修改、修复、验证或交付而新建、复制或重新导入一个工程；不得另建“完成版”“交付版”“最终版”等版本工程。
- 用户要求完成或交付时，只保留一个最终工程版本；候选版、备份、临时快照和重复压缩包只能放在系统临时目录（或 `EASYEDA_TMP_DIR`），交付工程目录和交付包不得保留多套 PCB/工程版本。
- 一个项目最多保留 2 个工程；第二个工程不是每次修改的默认步骤。已有 2 个或更多工程时，不再新增工程。
- 现有多余工程不得擅自删除，只有用户明确要求整理时才处理。

## 默认全在线保存（用户指定，2026-11-04）

- 今后完成嘉立创EDA原理图、PCB或工程任务后，默认将成果保存到嘉立创EDA的**全在线模式**，无需每次再次询问；用户另行指定保存方式时以当次要求为准。本地工程、导出文件或仅执行本地保存不能代替全在线保存。
- 在任务对应的原工程中保存并同步，保持工程名称与身份；需要从本地模式迁移时，先查明当前客户端支持的官方迁移方式，不通过复制、重新导入或新建“最终版”工程实现。完成后核实云端工程及最新修改已保存，并向用户提供工程名称及可取得的云端链接或 UUID。
- 未登录、网络不可用或客户端无法完成全在线保存时，保留已完成成果，明确说明尚未保存到全在线模式及具体原因，不将本地保存报告为云端保存成功。

## 本机连接与编辑核验（用户工作区规则）

- 每次调用 EDA API 前，扫描 `http://127.0.0.1:49620` 至 `:49629` 的 `/health`，确认 `service: "easyeda-bridge"` 与 `edaConnected`，再读取 `/eda-windows`。端口和窗口 ID 都可能变化，不沿用未经核验的旧值。
- 多窗口时，逐一用显式 `windowId` 查询当前工程 UUID，选择用户任务对应的工程；之后 `/execute` 也显式传该窗口 ID。修改前再次确认工程 UUID；当前活动窗口或工程标题不能代替此检查。任务能够确定目标工程时自行定位，不要求用户重复选择。
- 本机扩展及 Node.js 依赖已安装，仅有证据表明缺失时才安装。十个端口均拒绝连接表示桥接未运行；在本 skill 目录用 `npm run server` 隐藏后台启动并保持运行。若环境拒绝进程启动，说明原因一次，请用户启动并保持 PowerShell 窗口运行，然后等待连接；不要反复重装。桥接可访问但 `edaConnected: false` 时，检查 `run-api-gateway` 是否加载。
- 原理图或 PCB 修改前保存只读源快照，在原工程完成所需修改，再核验嘉立创EDA实际网表与 DRC；截图和手填网络名不能证明电气连接。长操作超时后先读实际状态，确认是否已经执行，避免重复创建图元。
- 只读审计需要打开其他页面时，记录并恢复原来的文档；用户要求原理图与 PCB 分开处理时遵守该边界。工程专属 UUID 从当前任务或对应 `AGENTS.md` 读取，不将数字频率计等其他工程 UUID 当作所有任务的默认目标。

## 快捷辅助脚本（`tools/easyeda-helper.mjs`）

为了减少手写桥接与审计脚手架出错，提供零依赖工具脚本 `node tools/easyeda-helper.mjs <subcommand>`：

- `status [--no-spawn]`：扫描 `49620–49629` 并校验 `service === "easyeda-bridge"`；未运行且未传 `--no-spawn` 时隐藏后台拉起官方 `bridge-server.mjs`，并逐个窗口显式查询工程名称与 UUID。
- `exec --window <windowId> (--code <js> | --file <path>)`：显式指定窗口执行任意 `eda.*` 代码（逃生舱）。
- `snapshot --window <windowId> [--out <path>]`：单次 RPC 采集当前 PCB 元件（位号、器件名、封装、坐标、旋转、层、锁定、LCSC ID）及图元计数快照并落盘到 `EASYEDA_TMP_DIR`（默认系统临时目录）。
- `diff --window <windowId> --baseline <snapshot.json>`：改后与基线快照结构化对比，列出新增、删除、坐标/旋转/层变化及计数变化，防止误改无关器件。
- `health --window <id> [--min-clearance-mil 40]`：单次 RPC 采集并输出交付前体检报告（BOM 汇总、原生 `pcb_Drc.check` 结果、按网络**最窄瓶颈线宽 `minWidthMil`** 估算 IPC-2221 载流、单焊盘/无走线网络提示、同层中心过近提醒及 `sharpCornerAudit` / `preDeliveryGate`）。交付任何 PCB 前要求 `preDeliveryGate.passed === true`（`drcErrorCount === 0`、`sharpCornerAudit.nonPadViaSharpCornerCount === 0`、`sharpCornerAudit.hairpinCount === 0`、`sharpCornerAudit.microSegmentCount === 0`），并仍须以保存重开 + 重建铺铜 + 原生 DRC + 嘉立创官方叠层表为最终准绳。
- `eprj3-info <path>`：离线检查 `.eprj3` 工程目录或单个 `.esch2`/`.epcb2`/`.epan2` JSON-Lines 文件记录分布，快速定位结构问题。
- `import-netlist --window <windowId> --type <EasyEDA|JLCEDA|Protel2|PADS|Allegro|DISA|DSNET> --file <netlistPath>`：调用 `eda.sch_Netlist.setNetlist(...)` 导入网表生成或更新原理图。

## PCB 制作与交付的经验入口（2026-11-07）

- 制作完整 PCB、导回自动布线、排查程序布线连通性或交付制板文件时，读取 [制作、验证与排障细节](references/pcb-build-verification.md)。该文补充真实引脚映射、保存重开后的连通性刷新、DSN/SES 约束、铺铜优先级及最终 Gerber 核验；现有工艺和用户规则继续适用。
- 以“位号／引脚号／网络”的结构化数据组织设计，完成后分别比较设计意图与实际原理图、实际原理图与 PCB；网表一致和铜线物理连通需分别验证。
- 大电流与敏感电路先布局和规划，普通信号使用受约束自动布线，导回后修正实际几何。对程序创建的铜线和过孔，保存重开、重建相关铺铜并保存后，再读原生 DRC；不以临时连接缓存判断最终结果。
- 制板交付读取最终实际 Gerber，检查铜层、钻孔、板框和相关禁区，预览与最新制造文件对应。区分设计目标、软件检查和实物测试；往次工程的尺寸、电池串数、线宽和功率不能直接作为新项目默认值。

## 模仿参考原理图与库器件（用户要求）

- 用户提供原理图并要求模仿时，保持相同电路部分的功能分区、布局、器件相对位置和连线拓扑，尽量复现可见走线路径；线色、线粗等样式差异可以接受。功能删改以用户确认的需求为准。
- 电阻、电容从嘉立创EDA旁边的常用库导入；其他器件从嘉立创EDA元件库查找。使用真实库符号及匹配封装，核对引脚与焊盘映射，确保可以正常导入 PCB；不要为描图自建巨大符号或随意缩放器件来模仿截图。
- 本用户要求采购时自行选型号：阻容按常规参数标注，非常见器件用“封装 功能 电气参数”描述，例如 `SOP-8 H桥 3–18V 5A`。该例只是描述格式，实际额定值仍须核对。保留库关联及工程内必要的器件身份用于核验，展示参数不能掩盖引脚兼容、外围电路和额定值约束。

## 器件选型、库来源与布线硬规则（用户要求，2026-12-02）

- **同一线路线宽保持一致，禁止中途线宽突变**：单条线路/支路全程维持统一线宽，不要为了从旁边焊盘挤过去而在中途突然变细再变粗；若旁边有焊盘阻挡导致当前线宽无法通过，优先**绕路或换层**处理。干线与支线确需不同线宽时，线宽切换只能发生在焊盘或过孔/分支节点处，不得出现在连续走线中途。
- **电容、电阻、电感（R/C/L）下方首层禁止走线**：不得在阻容感器件本体及两焊盘正下方的**器件所在表层（首层/同侧表层）**穿线或放置过孔；需要穿行时绕开器件本体或走另一层，器件自身引脚走线也应从焊盘外侧或垂直侧接入，避免穿过两焊盘之间的本体区域。
- **全板走线禁用 90° 直角与 `< 125°` 锐角/折返（用户要求，2026-12-03 / 2026-12-05）**：所有非焊盘/非过孔/非 T 型分支的连续走线拐角统一使用 **45° 倒角（`≥ 135°`）或圆弧**（尤其是 USB/高速差分对按 `d_out = d_in + pitch·(2−√2)` 保持等距对称 45° 转角、Buck `SW` 高 `dv/dt` 开关节点及大电流功率线）；走线尽量短直，禁止不必要绕行/驼峰、折返（hairpins/foldbacks）及 `< 4 mil` 碎倒角斑点（micro-chamfer blobs）；差分对在拓扑可行时优先单层无过孔走通；脚本或自动布线导回后**必须逐拐点扫描全板夹角**，主动消除 85°–95° 直角以及 `< 125°` 锐角折返（acid trap / 尖角残铜），不得以“原生 DRC 通过”代替几何转角审计。
- **器件尽量选用低成本常用料**：在满足电气额定值、封装与现货要求的前提下，优先选择便宜、常见、易采购的料号（优先立创基础库与通用阻容感）。
- **只能从立创商城或嘉立创自带库导入元器件，严格禁止新建元器件**：所有符号、封装与器件必须直接来源于立创商城（LCSC）或嘉立创EDA自带系统库/常用库，禁止自建或用脚本生成新符号、新封装、新器件；若标准库与立创商城均找不到合适的现成器件，应立即停下向用户说明缺口并等待确认，不得自行造库。
- **不要防御性地增加过多保护器件**：按实际电路需求保持精简设计，不主动堆砌非必要的 TVS、ESD、保险丝、防反接、冗余缓冲/钳位等防御性保护器件；若某处确实需要保护，先向用户说明风险与理由，经确认后再添加。
- **选型前必查嘉立创 SMT 实时库存、预售/联动余量、基础库/免换料费属性与阶梯参考价（用户要求，2026-12-02）**：
  - **无私有库存前提**：本用户**没有私有库存和个人备料**，一律仅按嘉立创公共 SMT 库存选型；不要依赖 `eda.lib_Device.getByLcscIds()`（无实时库存与价格，且大批量易超时）。
  - **免登录实时查询接口**：优先直接调用公开接口 `POST https://jlcpcb.com/api/overseas-pcb-order/v1/shoppingCart/smtGood/selectSmtComponentList`（JSON 请求体 `{"keyword":"...","pageSize":30,"currentPage":1}`，无需登录也无需过滑块），核对并读取 `componentCode`（立创编号）、`stockCount`（现货可用库存）、`canPresaleNumber`（预售/可联动采购余量）、`componentLibraryType`（`base` = 基础库免换料费 / `expand` = 扩展库）、`preferredComponentFlag`（`true` = 扩展库免换料费/优选料）及 `componentPrices`（USD 阶梯价，国内 RMB 约按 `×6.1–6.5` 估算）。如需核对国内精确 RMB 单价或立创商城共享备货，可在用户已登录的 `https://www.jlc-smt.com/` 页面中查看，但**严禁尝试自动破解或拖动滑块验证码**。
  - **查询与入库实操避坑**：① 接口不会在服务端按 `preferredComponentFlag` 过滤，需拉取结果后在客户端筛选/排序；② 搜索基础库贴片电容时不要在关键词里硬加 `"16V"` 等低耐压后缀（基础库大容量常见 `25V`/`50V`）；③ 搜索 MΩ 电阻时带 `"Ω"` 单位提高命中率；④ `eda.lib_Device.getByLcscIds()` 每次分批 3–4 个编号调用防超时，且放置器件前务必先验 `eda.lib_Device.get(uuid, libUuid)` 返回非 `null`（避开如 `C96123` 等坏 UUID 导致 `create` 挂死）。
  - **SMT 低成本选型准则**：贴片阻容尽量合并为 **100% 基础库（`base`）** 常用料；IC/电感/开关优先选 `stockCount` 充足且为 `base` 或 `preferredComponentFlag=true` 的免换料费国产替代料；避开 `stockCount=0`、无 SMT 贴片属性、非商城占位编号（`C99000xxxx`）和高换料费生僻 E96 阻值；直插接插件（排针/排母/XH/PH/VH 等）默认建议 SMT 下单设为不贴片（DNP）买散料手焊，并明确告知单板料费、收费扩展料种数及库存/预售余量。

Control EasyEDA Pro (嘉立创EDA专业版) programmatically through AI. This skill provides:

1. **Complete API reference** — 120 classes, 62 enums, 70 interfaces, 19 type aliases
2. **WebSocket bridge** — Execute code in the running EasyEDA Pro client
3. **Code patterns** — Common operations for PCB, schematic, library, and project management
4. **Document source format reference** — File format specifications for project, schematic, and PCB sources when users need to analyze or modify EasyEDA document source directly instead of using the API

This skill supports not only live debugging in EasyEDA, but also EasyEDA extension development.
During EasyEDA extension development, AI agents can use the extension-related documentation, API references, type information, usage examples, and bridge-based debugging capabilities provided by this skill to look up APIs, write code, and validate behavior during integration and debugging.


## 嘉立创两层板参数（用户提供，2026-10-02）

- ESP32教学开发板项目以降低成本为目标，**能用两层实现就优先两层**；先完成合理布局和布线评估，不因已有四层叠层资料直接选四层。其他项目仍按其需求决定层数，不把这次选择变成所有工程的强制要求。
- 本次用户指定板厂为**嘉立创**。两层采用 `JLC0216A`；[用户提供的两层阻抗计算结果](references/user-impedance-JLC0216A-90ohm.png)给出：USB `D+/D−` 目标 **90 Ω差分**，走 **L1顶层**、参考 **L2底层地**，线宽 **W1=29 mil（0.7366 mm）**、两线边缘间距 **S1=8 mil（0.2032 mm）**。
- 该截图的结构为顶铜 `0.0300 mm`、芯板介质 `1.4300 mm`、底铜 `0.0300 mm`，合计约 `1.49 mm`；芯板标注“1.5 mm 1/1 OZ 含铜”，截图总厚范围 `1.34–1.64 mm`。保留这些原始数值，不擅自改成另一种1.6 mm模型；EDA默认介电常数不是本次板厂确认值。
- 同一叠层、铜厚和布线层可以沿用该板厂计算线宽/间距，保持底层地参考连续；连接器和芯片焊盘处允许必要、短的收窄扇出，实际核对支路、换层、间距和长度差。截图“阻值公差0.5”是计算界面输入，不能当作板厂制造保证的±0.5 Ω或±0.5%。
- [四层USB阻抗计算结果](references/user-impedance-JLC04161H-3313-90ohm.png)：`JLC04161H-3313`，90 Ω差分，L1参考L2，**W1=6.1 mil（0.15494 mm）、S1=8 mil（0.2032 mm）**；只有实际选用 `3313` 四层叠层时才使用。两层 29 mil、四层 3313 的 6.1 mil 与四层 7628 的 9.7 mil 不可混用。
- 已提供的对应计算结果无需再次索取；若实际叠层编号、铜厚、层或参考地改变，再按改变后的工艺核算。下单说明中记录板厂、叠层编号、目标阻抗、线宽/间距和参考层。

## 默认四层板叠层：嘉立创 `JLC04161H-7628`（用户更新指定）

- **当前默认四层 PCB 叠层为嘉立创 `JLC04161H-7628`**（`1.59 mm ±10%`，外铜 1 oz、内铜 0.5 oz，`7628×1` 压合 PP=`0.2104 mm` / Dk `4.4`）：
  - **90 Ω USB 差分（L1 参考 L2）**：参考 **W ≈ `9.7 mil` / S = `6 mil`**（拓扑可行时优先单层无过孔走通）。
  - **50 Ω 单端微带主干（L1 参考 L2）**：见 [官方 7628 叠层与 L1/L2 50Ω 计算](references/jlc-7628-50ohm-L1.md)，带阻焊微带主干 **W1 = `13.8 mil`（0.35052 mm）**，W2 = `13.3 mil`，官方正算 `49.95696 Ω`（适用条件、铜厚工艺模型和原始参数见该文与 `references/jlc-7628-50ohm-evidence.json`；不能套用 3313 的 `5.9 mil`）。
- 缺少板厂参数时先查本 skill 及官方工具/模板；可公开查得的资料主动查证并记录来源、输入、输出及日期，不反复要求用户提供。无法取得的关键参数才请求补充，未确认前暂缓对应控阻抗布线。

## 嘉立创 `JLC04161H-3313` 四层板（指定时使用）

- 若项目明确指定采用嘉立创 `JLC04161H-3313`（成品板厚 `1.56 mm ±10%`），沿用以下已确认参数（来源：[用户提供的叠层表](references/user-stackup-JLC04161H-3313.png)），不得与 `7628` 混用。自顶层至底层如下，厚度均为 mm：

| 层别 | 材料／结构 | 标称厚度 |
|---|---|---:|
| 顶层铜 | 顶层线路 | 0.0350 |
| 上侧介质 | PP 3313 × 1 | 0.0994 |
| 内层铜 1 | 中间线路 1 | 0.0152 |
| 芯板介质 | core | 1.2650 |
| 内层铜 2 | 中间线路 2 | 0.0152 |
| 下侧介质 | PP 3313 × 1 | 0.0994 |
| 底层铜 | 底层线路 | 0.0350 |

- 铜层与介质厚度合计 `1.5642 mm`，对应表中约 `1.56 mm`。芯板的“1.3 mm H/HOZ 含铜”标注包含内层铜，芯板介质净厚仍为 `1.2650 mm`；不得重复计入铜厚，也不要为凑成 1.6 mm 擅自改变介质厚度。表中的 `±10%` 是板厚公差，不是阻抗公差；阻焊参数未在图中给出。
- 控阻抗时使用板厂对 **同一叠层编号** 的计算模型或确认结果，核对介电常数及适用频率、计算采用的铜厚定义、阻焊、参考地层、线宽、线间距／邻近地铜间距及阻抗公差。叠层厚度表本身未提供介电常数和损耗，不得将通用 `Dk=4.5` 等占位值视为板厂确认参数。能从板厂资料取得的缺项主动查证；不要重复索取本表已给出的层数和厚度。
- 用户另提供了[该叠层的板厂 50 Ω 计算结果](references/user-impedance-JLC04161H-3313-50ohm-L1.png)：**外层单端微带线，信号层 L1、下参考层 L2，线宽 W1 = 5.9 mil = 0.14986 mm**。在本叠层与该模型一致、L2 地参考连续的条件下，可用于 LTE/GNSS 的 50 Ω 走线；已有板厂计算结果时，无需为了复算同一结果重复索取 Dk。改变走线层、参考层或改成同层地铜靠近的共面模型时，要用对应模型重新计算；不得把 5.9 mil 套用于所有网络。
- 计算截图中的 PP 材料参数是 `3313 RC57% 4.2mil`：RC57% 是树脂含量，4.2 mil 是材料厚度标注，均不是介电常数；压合后介质厚度使用表中的 0.0994 mm。截图的“阻值公差 0.5”未显示单位及制造承诺，不得直接解释成成板阻抗公差 ±0.5 Ω 或 ±0.5%。

## 差分布线与阻抗控制（用户要求）

- PCB 布线前先识别需要控制单端或差分阻抗的网络，依据接口规范、器件数据手册和信号边沿判断；包括 USB D+/D−、高速存储器、以太网、LVDS 等相关网络。晶振连线不能仅因有两根线就认定为差分对，应遵循芯片和晶振的布局要求。
- **需要控制阻抗的网络，在用户提供对应板厂工艺和叠层参数之前，保留未布线，不得用默认线宽、间距先完成，也不得让自动布线器布这些网络。** 可以继续布局、预留成对通道及处理其他网络。明确告诉用户哪些网络待布、缺少哪些参数；整体布线授权不代表可以省略这个条件。
- 已收到的工艺资料可以沿用，不要重复索取。核对资料是否覆盖实际布线层、参考层、介质厚度与介电常数、成品铜厚及阻抗公差；若缺少计算所需参数，仍暂缓对应网络，并请求补充。区分基铜与电镀后的成品铜厚，不能仅凭“四层、1.6 mm、1 oz”推定线宽、间距或阻抗。
- 参数齐全后，依据接口规定的目标阻抗，用板厂阻抗计算工具、可靠场求解器或板厂确认的线宽/间距设置网络规则，再进行布线。USB 通常以 90 Ω 差分为目标，其他接口按对应规范确定。记录计算所用叠层、走线层、参考层、线宽、两线边缘间距及目标公差；近似公式的估算不能作为制造阻抗已验证的结论。
- 差分网络应明确配对，尽量保持相同层、相同线宽和稳定间距，成对转弯；器件扇出、连接器和保护器件处的分离应尽量短。避免为机械对称或盲目等长增加绕行，长度差按接口和器件要求控制。参考地保持连续，避免跨分割或空洞；换层时检查新参考层和回流路径，必要时在附近增加接地过孔。
- 审核实际铜线几何及参考平面，检查整段路径的线宽、边缘间距、分离段、支路/残桩、过孔和长度差。网络命名、差分规则存在、DRC 为零或外观平行，都不能单独证明达到目标阻抗。交付时区分设计估算、板厂确认和实物测试，并注明仍待工艺资料的未布网络。

## 晶振布局、转角与禁铺铜（用户要求）

- 晶振及两只负载电容按振荡回路一起布局。**负载电容优先放在晶振与 MCU／对应芯片之间，靠近各自的晶振信号脚**，信号端接入短的振荡节点，地端就近形成小回路。不要默认把电容放在晶振背离芯片的一侧，随后用长支路或换层绕接；确有器件手册或空间限制时，说明布局依据并检查实际路径。
- **晶振信号走线避免 90° 直角与锐角，使用短的 45° 转角或圆弧**，尽量同层、无信号过孔、无长支路与残桩。不为对称或盲目等长增加绕行。核对实际铜线连接处的夹角，不能只检查单个图元或以 DRC 为零代替检查；不把直角一概解释为晶振必然不起振。
- **本用户要求晶振附近禁止铺铜**：按晶振实体、负载电容及振荡信号路径划定局部区域，并在相关铜层设置真实的禁铺铜约束；多层板应核对顶层、底层及区域下方的内层。禁区应有局部余量，避免用过大的矩形切断无关电路的地参考。器件位置或走线改变后同步更新禁区。禁止仅隐藏铺铜显示、只在一个未显示的层处理，或用丝印框代替电气约束。
- 禁铺铜针对自动铺铜及铜皮填充，保留振荡器件的焊盘、必要信号线和明确的接地连接。使用嘉立创EDA 的 `NO_POURS` 区域；不要误设 `NO_WIRES`／`NO_COMPONENTS`，把必要线路和器件也禁掉。其他信号避开晶振区域；切去内层地铜后，确认电容地端、晶振外壳地及接地过孔仍通过短连接回到芯片地或禁区外地参考，避免孤岛和悬空地。
- 修改后重新铺铜、保存并重开，检查实际铜皮／Gerber 在指定层确实退出禁区，同时检查网络、转角、局部接地、间距及 DRC。容值匹配另按晶振 CL、芯片及 PCB 寄生电容复核，不能凭电容摆放位置猜测或改动容值。

## Architecture

```
┌───────────┐   HTTP/WS     ┌─────────────────┐   WebSocket   ┌───────────┐
│ AI Agent  │ ◄───────────► │  Bridge Server  │ ◄───────────► │  EasyEDA  │
│           │  Port Range   │  (Node.js)      │  Port Range   │  (Client) │
└───────────┘  49620-49629  └─────────────────┘  49620-49629  └───────────┘
```

The server auto-selects an available port from 49620-49629 on startup.
Both AI and EDA clients auto-discover the server by scanning the port range
and verifying a handshake (`service: "easyeda-bridge"`).

### Multi-Window Bridge Connection Checklist

Before suggesting extension/dependency installation, scan ports 49620–49629 for `/health` and verify `service: "easyeda-bridge"`. If none responds, the bridge server is stopped; start `npm run server` from the `easyeda-api` skill directory as a hidden background process (or run `node tools/easyeda-helper.mjs status`), then rescan. If the environment refuses to start the background process, ask the user to run that command in a terminal and keep it open rather than retrying the same rejected launch. If `/health` responds but `edaConnected` is false, verify that the `run-api-gateway` extension is loaded in EasyEDA Pro. With multiple connected windows, inspect `/eda-windows`, query each window's project UUID explicitly (`eda.dmt_Project.getCurrentProjectInfo()`), and always pass the intended `windowId` explicitly to `/execute` — never rely on a cached `windowId` across sessions or assume the active window matches the target project. Check any project-local `AGENTS.md` for board-specific constraints.

## Quick Start

### 1. Command Triggers

When user says **"嘉立创EDA，启动！"**, **"立创EDA，启动！"**, or **"EDA，启动！"**:

**IMPORTANT: Session initialization** — Reply immediately with this exact text to set the correct session title:

```
📋 EasyEDA Session
```

Then proceed with the setup steps below.

### 2. Install dependencies (if needed)

```bash
cd ${CLAUDE_SKILL_DIR} && npm install
```

### 3. Start bridge server

> **⚠️ IMPORTANT**: The bridge server must run in the background. Do NOT run it in the foreground, or the AI will block waiting for the server to exit.

```bash
# Check if bridge is already running
for port in $(seq 49620 49629); do
  resp=$(curl -s http://localhost:$port/health 2>/dev/null)
  if echo "$resp" | grep -q '"easyeda-bridge"'; then
    echo "Bridge already running on port $port"
    BRIDGE_PORT=$port
    break
  fi
done

# Start bridge if not running
if [ -z "$BRIDGE_PORT" ]; then
  node ${CLAUDE_SKILL_DIR}/scripts/bridge-server.mjs &
  sleep 2
  # Find the port bridge is running on
  for port in $(seq 49620 49629); do
    resp=$(curl -s http://localhost:$port/health 2>/dev/null)
    if echo "$resp" | grep -q '"easyeda-bridge"'; then
      BRIDGE_PORT=$port
      break
    fi
  done
fi

echo "Bridge running on port: ${BRIDGE_PORT:-unknown}"
```

### 4. Connect EasyEDA

Install the `run-api-gateway.eext` extension in EasyEDA Pro. Download link:

- https://jlc-ext.com/item/oshwhub/run-api-gateway

After the extension is loaded, it will automatically establish the WebSocket connection.

### 5. Verify connection and select EDA window

```bash
# Check bridge and EDA connection status
curl http://localhost:${BRIDGE_PORT:-49620}/health

# List all connected EDA windows
curl http://localhost:${BRIDGE_PORT:-49620}/eda-windows
```

The `/eda-windows` response looks like:
```json
{
  "windows": [
    { "windowId": "abc-123", "connected": true, "active": true },
    { "windowId": "def-456", "connected": true, "active": false }
  ],
  "activeWindowId": "abc-123",
  "count": 2
}
```

**Handle based on window count**:
- **0 windows**: Tell user "No EasyEDA window is connected. Please ensure the EasyEDA extension (run-api-gateway.eext) is installed and loaded in EasyEDA. Download: https://jlc-ext.com/item/oshwhub/run-api-gateway"
- **1 window**: Auto-selected as active. Tell user: "✅ Connected! Active EDA window: abc-123. Ready to work."
- **2+ windows**: Show the available windows and ask user to select:
  ```
  Multiple EDA windows detected:
  - abc-123 (active)
  - def-456
  
  Which EDA window should I use?
  ```

**Select a window**:
```bash
curl -X POST http://localhost:${BRIDGE_PORT}/eda-windows/select \
  -H "Content-Type: application/json" \
  -d '{"windowId": "abc-123"}'
```

After selection, confirm: "✅ Active EDA window: abc-123. Ready to work."

### 6. Execute code on EDA

```bash
curl -X POST http://localhost:${BRIDGE_PORT:-49620}/execute \
  -H "Content-Type: application/json" \
  -d '{"code": "return await eda.dmt_Project.getCurrentProjectInfo();"}'
```

## API Documentation

The full API reference is in the [references/](references/) directory:

- [references/_index.md](references/_index.md) — Master index of all classes, enums, interfaces, and types
- [references/_quick-reference.md](references/_quick-reference.md) — All method signatures for rapid lookup
- `references/classes/` — 120 class docs (DMT_*, PCB_*, SCH_*, LIB_*, SYS_*, IPCB_*, ISCH_*)
- `references/enums/` — 62 enum docs
- `references/interfaces/` — 70 interface docs
- `references/types/` — 19 type alias docs

### How to look up API

1. **Start with `_index.md`** to find the right class/module for the task
2. **Read the class doc** (e.g., `references/classes/DMT_Board.md`) for all methods and signatures
3. **Use `_quick-reference.md`** for fast method signature lookup across all classes
4. **Check enums/interfaces** for parameter types and return types

### Document Source Format Documentation

If the user needs to analyze or modify EasyEDA document source directly instead of using the API, use the documents in the [format/](format/) directory.

- [format/index.md](format/index.md) — Overview of the EasyEDA document source format references and version notes
- `format/project/` — Project source structure, metadata, blobs, variants, and grouping data
- `format/schematic/` — Schematic source format, including structure, wires, shapes, pins, components, and tables
- `format/pcb/` — PCB source format, including primitives, pads and vias, shapes, text, attributes, rules, and panel data

Use these files when the task is about understanding source layout, generating compatible document source, or editing source data that will later be imported back into EasyEDA.

### API Module Overview

| Prefix | Domain | Key Classes |
|--------|--------|-------------|
| `DMT_` | Document management | Board, EditorControl, Folder, Panel, Pcb, Project, Schematic, SelectControl, Team, Workspace |
| `PCB_` | PCB & Footprint | Document, Drc, Event, Layer, Net, Primitive, PrimitiveComponent, PrimitiveLine, PrimitivePad, PrimitivePour, PrimitiveVia, SelectControl |
| `SCH_` | Schematic | Document, Event, Primitive, PrimitiveComponent, PrimitiveWire, SelectControl |
| `LIB_` | Library | 3DModel, Cbb, Classification, Device, Footprint, LibrariesList, PanelLibrary, SelectControl, Symbol |
| `SYS_` | System | Dialog, Environment, FileManager, FileSystem, FontManager, HeaderMenu, I18n, IFrame, LoadingAndProgressBar, Log, Message, MessageBox, MessageBus, PanelControl, Setting, ShortcutKey, Storage, Timer, ToastMessage, WebSocket, Window |
| `IPCB_` | PCB interfaces (图元) | PrimitiveArc, PrimitiveComponent, PrimitivePad, PrimitiveFill, PrimitivePour, PrimitiveRegion, PrimitiveVia, ... |
| `ISCH_` | Schematic interfaces (图元) | PrimitiveArc, PrimitiveComponent, PrimitiveWire, PrimitiveText, PrimitiveRectangle, ... |
| `EPCB_` / `ESCH_` | Enums | PrimitiveType, Layer, PadType, ... |

## Code Execution Context

All code runs inside EasyEDA Pro's browser runtime as:

```javascript
async function(eda) {
  // Your code here — `eda` is the global EDA API object
  // You MUST use `return` to send results back
  // Do not add comments to the generated code, as the code is typically executed as a single line
}
```

**Critical rules:**
- The `eda` object provides access to all API modules (e.g., `eda.dmt_Board`, `eda.pcb_Primitive`).
- Always refer to the API documentation for correct usage.
- Do not add comments to the generated code, as the code is typically executed as a single line.
- Always use `return` to get results — `console.log` output is NOT captured.
- All API methods returning promises must be `await`ed.
- Code runs in browser context — no Node.js APIs (fs, path, etc.) available.
- Use `eda.sys_Message.showToastMessage(msg)` for user-visible notifications.
- When reviewing API documentation and encountering enumerations, do not guess the enumeration values. You must use the enumeration members, for example: `EPCB_LayerId.TOP` instead of `1` for the layer parameter in PCB primitive creation.

### Extension Runtime Constraints

When writing EasyEDA extensions, standard browser APIs are **forbidden** in the main process. Use EDA-provided alternatives:

| Purpose | ❌ Forbidden | ✅ Use Instead |
|---------|-------------|----------------|
| Get user input | — | `eda.sys_Dialog.showInputDialog()` |
| User selection | — | `eda.sys_Dialog.showSelectDialog()` |
| Show message | `alert()` | `eda.sys_Dialog.showInformationMessage()` |
| Confirm action | `confirm()` | `eda.sys_Dialog.showConfirmationMessage()` |
| Toast notification | DOM manipulation | `eda.sys_Message.showToastMessage()` |
| Store data | `localStorage` (main process) | `eda.sys_Storage.setExtensionUserConfig(key, value)` |
| Custom UI | Manipulate host DOM | `eda.sys_IFrame.openIFrame()` |
| Show HTML | `showInformationMessage(html)` | Must use iframe |
| Open link | `window.open()` | `eda.sys_Window.open()` |
| Browser hardware API | Use in main process | Available in iframe (`navigator.serial`, etc.) |

**Note:** `localStorage`, `window`, `document` etc. are available **inside `sys_IFrame`** but NOT in the main extension process.

### Extension ↔ IFrame Data Passing

The main extension process and `sys_IFrame` iframe are **isolated contexts**. To pass data between them:

**Option A (Recommended):** Use `eda.sys_Storage` as a bridge
```javascript
// In main extension process:
await eda.sys_Storage.setExtensionUserConfig('myKey', JSON.stringify(data));

// In iframe:
const data = JSON.parse(await eda.sys_Storage.getExtensionUserConfig('myKey'));
```

**Option B:** Both contexts can access `eda` directly — call the same API from either side
```javascript
// In iframe HTML (NOT window.parent.eda):
const info = await eda.dmt_Project.getCurrentProjectInfo();
```

## Communication Protocol

### Port Discovery

The bridge server listens on the first available port in **49620-49629**.
To find the server, scan the range and verify the service identity:

```bash
for port in $(seq 49620 49629); do
  resp=$(curl -s http://127.0.0.1:$port/health 2>/dev/null)
  if echo "$resp" | grep -q '"easyeda-bridge"'; then
    BRIDGE_PORT=$port; break
  fi
done
```

### Handshake

- **HTTP**: `GET /health` returns `{ "service": "easyeda-bridge", "edaConnected": bool, ... }`
- **WebSocket**: On connect, server sends `{ "type": "handshake", "service": "easyeda-bridge" }`
- Clients MUST verify `service === "easyeda-bridge"` before using the connection

### Message Format

JSON messages over WebSocket / HTTP:

| Field | Type | Description |
|-------|------|-------------|
| `type` | `"execute"` \| `"result"` \| `"error"` \| `"ping"` \| `"pong"` \| `"handshake"` | Message type |
| `id` | `string` | Request UUID for matching request/response |
| `code` | `string` | JavaScript code to execute (for `execute` type) |
| `result` | `any` | Execution result (for `result` type) |
| `error` | `string` | Error message (for `error` type) |
| `service` | `string` | Service identifier (for `handshake` type) |
| `timestamp` | `number` | Unix milliseconds |

## Common Patterns

### Project & Board Operations

**This user's PCB size default:** When the user has not specified board dimensions, use a 100 mm × 100 mm board outline (about 3937 mil × 3937 mil). An explicit board size or mechanical drawing for the current task overrides this default. Confirm that the component layout and edge clearances fit before routing.

```javascript
// Get current project info
return await eda.dmt_Project.getCurrentProjectInfo();

// List all boards in project
return await eda.dmt_Board.getAllBoardsInfo();

// Create a new board (optionally link to schematic/PCB)
return await eda.dmt_Board.createBoard();

// Switch to a document tab
await eda.dmt_EditorControl.activateDocument(tabId);
```

### Example: Open a project by name and open its first schematic page

```javascript
const targetProjectName = 'NE555 Circuit';

// 1. Enumerate projects by team/folder and find the target by name
const teams = await eda.dmt_Team.getAllTeamsInfo();
const seenProjectUuid = new Set();
let targetProjectUuid = null;

for (const team of teams || []) {
  const teamProjects = await eda.dmt_Project.getAllProjectsUuid(team.uuid);
  for (const projectUuid of teamProjects || []) {
    if (seenProjectUuid.has(projectUuid)) continue;
    seenProjectUuid.add(projectUuid);

    const info = await eda.dmt_Project.getProjectInfo(projectUuid);
    const name = info?.friendlyName || info?.name || '';
    if (name === targetProjectName) {
      targetProjectUuid = projectUuid;
      break;
    }
  }
  if (targetProjectUuid) break;

  const folderUuids = await eda.dmt_Folder.getAllFoldersUuid(team.uuid);
  for (const folderUuid of folderUuids || []) {
    const folderProjects = await eda.dmt_Project.getAllProjectsUuid(team.uuid, folderUuid);
    for (const projectUuid of folderProjects || []) {
      if (seenProjectUuid.has(projectUuid)) continue;
      seenProjectUuid.add(projectUuid);

      const info = await eda.dmt_Project.getProjectInfo(projectUuid);
      const name = info?.friendlyName || info?.name || '';
      if (name === targetProjectName) {
        targetProjectUuid = projectUuid;
        break;
      }
    }
    if (targetProjectUuid) break;
  }
  if (targetProjectUuid) break;
}

if (!targetProjectUuid) {
  throw new Error(`Project not found: ${targetProjectName}`);
}

// 2. Open the project
const opened = await eda.dmt_Project.openProject(targetProjectUuid);
if (!opened) {
  throw new Error(`Failed to open project: ${targetProjectName}`);
}

// 3. Get the first schematic page and open it
const schematics = await eda.dmt_Schematic.getAllSchematicsInfo();
if (!Array.isArray(schematics) || schematics.length === 0) {
  throw new Error(`No schematics found in project: ${targetProjectName}`);
}

const firstSchematic = schematics[0];
const pages = await eda.dmt_Schematic.getAllSchematicPagesInfo();
const firstPage = (pages || []).find((page) => page.parentSchematicUuid === firstSchematic.uuid)
  || firstSchematic.page?.[0];

if (!firstPage) {
  throw new Error(`No schematic page found in: ${firstSchematic.name}`);
}

const tabId = await eda.dmt_EditorControl.openDocument(firstPage.uuid);

return {
  projectUuid: targetProjectUuid,
  schematicUuid: firstSchematic.uuid,
  pageUuid: firstPage.uuid,
  tabId,
};
```

**Notes:**
- `dmt_Project.getAllProjectsUuid()` is **not** a global no-arg enumerator in practice. To reliably find a project by name, iterate teams first, then folders.
- `openProject(projectUuid)` may discard unsaved changes in the currently opened project. Be careful before calling it.

### PCB pad-entry routing (this user's preference)

Avoid a last-moment 90° bend immediately before a component pad, including in pin fanout. Plan the approach earlier, use 45° transitions where needed, and enter the pad centrally on a straight segment aligned with its long axis where practical. Check the final approach segments as well as the main route; preserve clearance, differential-pair geometry, controlled impedance, and ground return paths. This preference concerns abrupt bends before the pad, not perpendicular entry through the pad boundary itself.

### PCB component clearance and hand soldering

Check actual component bodies, courtyards, pad access, and assembly height on each mounted side before routing and after moving parts. Same-side component bodies must not overlap; leave room for a soldering iron and tweezers, especially beside module shields, connectors, and large capacitors. A clean electrical DRC alone does not establish mechanical fit or solderability. For this user's hand-soldered boards, aim for at least 1 mm between adjacent bodies where practical, and provide more space when their height or pad position requires it. An explicitly raised module may cover shorter parts only when verified height clearance and assembly order still allow soldering and inspection. Move conflicting parts and repair affected routing; do not hide a collision by removing body outlines, courtyards, or 3D models.

### PCB Primitive Operations

```javascript
// Get selected primitives
const selected = eda.pcb_SelectControl.getAllSelectedPrimitives_PrimitiveId();

// Create a line on copper layer
// Layer parameter uses EPCB_LayerId enum — see references/enums/EPCB_LayerId.md
await eda.pcb_PrimitiveLine.create(
  "GND",                       // net (string)
  EPCB_LayerId.TOP,            // layer — use enum, NOT raw number
  0,                           // startX (unit: 1mil)
  0,                           // startY (unit: 1mil)
  1000,                        // endX (unit: 1mil)
  0,                           // endY (unit: 1mil)
  10,                          // lineWidth
  false                        // primitiveLock
);

// Modify an existing primitive (async pattern)
const prim = await eda.pcb_PrimitiveComponent.get([id]);
const asyncPrim = prim.toAsync();
asyncPrim.setState_X(newX);
asyncPrim.setState_Y(newY);
asyncPrim.done();
```

### PCB Async Primitive Pattern (IMPORTANT)

For **modifying** PCB/SCH primitives, you must use the async pattern:

```javascript
// 1. Get the primitive
const prim = await eda.pcb_PrimitiveVia.get([viaId]);
// 2. Convert to async mode
const asyncPrim = prim.toAsync();
// 3. Set new values
asyncPrim.setState_X(newX);
asyncPrim.setState_Y(newY);
asyncPrim.setState_Diameter(diameter);
// 4. Apply changes
asyncPrim.done();
```

### Schematic Operations

```javascript
// Get all pages
return await eda.dmt_Schematic.getAllSchematicDocumentsInfo();

// Create a schematic component
// component parameter requires {libraryUuid, uuid} object — NOT a plain string
await eda.sch_PrimitiveComponent.create(
  { libraryUuid: "...", uuid: "device-uuid-from-library" },  // component object
  5000,                        // x (unit: 0.01inch = 10mil)
  5000,                        // y (unit: 0.01inch = 10mil)
  "",                          // subPartName
  0,                           // rotation (degrees, plain number)
  false,                       // mirror
  true,                        // addIntoBom
  true                         // addIntoPcb
);

// Get selected schematic primitives
const ids = eda.sch_SelectControl.getAllSelectedPrimitives_PrimitiveId();
```

### Library Operations

```javascript
// List all libraries in workspace
return await eda.lib_LibrariesList.getAllLibrariesList();

// Search devices
return await eda.lib_Device.search("STM32");

// Get symbol info
return await eda.lib_Symbol.get(symbolUuid);
```

### System Functions

```javascript
// Show toast message
eda.sys_Message.showToastMessage("Operation complete!");

// Show confirm dialog
const confirmed = await eda.sys_Dialog.showConfirmationMessage("Proceed?");

// File system (limited to extension sandbox)
const content = await eda.sys_FileSystem.readFileFromFileSystem(path);
await eda.sys_FileSystem.saveFileToFileSystem(path, content);
```

### DRC (Design Rule Check)

```javascript
// Run DRC check
const passed = await eda.pcb_Drc.check(true, true, false);
// passed is boolean: true if DRC passed, false if errors found
```

## Common Mistakes

### Read API Signatures Carefully (CRITICAL)

**Before calling ANY API method, you MUST read the full signature from `references/` — including parameter types, return type, and remarks.**

AI agents frequently make these errors due to skimming documentation:

**Error 1: Not `await`ing Promise-returning methods**

Almost all EDA API methods return `Promise<T>`. If you forget `await`, you get a Promise object instead of the actual result.

```javascript
// WRONG: Missing await — result is a Promise, not the project info
const project = eda.dmt_Project.getCurrentProjectInfo();
console.log(project); // Promise { <pending> }

// CORRECT: Always await async methods
const project = await eda.dmt_Project.getCurrentProjectInfo();
console.log(project); // { uuid: "...", name: "...", ... }
```

**How to know if a method needs `await`:** Check the return type in the signature. If it says `Promise<...>`, you MUST `await` it.

```typescript
// From references/classes/DMT_Project.md:
getCurrentProjectInfo(): Promise<IDMT_ProjectItem | null>
//                       ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
//                       This is a Promise — you MUST await it
```

**Error 2: Using raw numbers instead of enum values**

Many parameters expect specific enum values. Using wrong numbers silently produces incorrect behavior.

```javascript
// WRONG: What does layer "1" mean? Which copper layer? Signal? Mask?
await eda.pcb_PrimitiveLine.create("GND", 1, 0, 0, 1000, 0, 10, false);

// CORRECT: Use the enum — EPCB_LayerId.TOP is clear and type-safe
// Check references/enums/EPCB_LayerId.md for the correct value
await eda.pcb_PrimitiveLine.create("GND", EPCB_LayerId.TOP, 0, 0, 1000, 0, 10, false);
```

**Always look up enums in `references/enums/` before using numeric constants.**

**Error 3: Assuming parameter types without checking**

Different APIs use different units, different ID formats, and different optional parameter conventions. Never assume.

```javascript
// WRONG: Assuming create() parameters match modify() parameters
// create() and modify() often have DIFFERENT parameter orders/types

// CORRECT: Always read the exact signature for the method you're calling
// Check references/classes/<ClassName>.md for each method's specific signature
```

**Summary — Before every API call:**
1. **Read the signature** — parameter types, return type, all in `references/classes/`
2. **`await` if `Promise`** — check return type for `Promise<...>`
3. **Use enums** — look up in `references/enums/` instead of guessing numbers/strings
4. **Check remarks** — the "备注" section often has critical usage notes

### Coordinate Unit (CRITICAL)

**Different domains use different coordinate units:**

| Domain | Unit | Conversion |
|--------|------|------------|
| **PCB** | 1mil | 1mm ≈ 39.37 units |
| **Schematic** | 0.01inch (10mil) | 1mm ≈ 3.937 units |

**This is the #1 mistake AI agents make.** Mixing up the units will place components incorrectly.

- PCB: 1 unit = 1mil = 0.001 inch = 0.0254 mm
- Schematic: 1 unit = 0.01inch = 10mil = 0.254 mm

If you use the wrong unit, components will be placed **10x too far** from their intended position.

```javascript
// WRONG: thinking unit is 1mil (it's actually 0.01inch = 10mil)
// Placing at x=500 thinking it's 500mil = 0.5inch — but 500 units = 5000mil = 5inch!
await eda.sch_PrimitiveComponent.create({libraryUuid: "...", uuid: "dev-uuid"}, 500, 0, "", 0, false, true, true);

// CORRECT: 50 units = 500mil = 0.5inch (in 0.01inch units)
await eda.sch_PrimitiveComponent.create({libraryUuid: "...", uuid: "dev-uuid"}, 50, 0, "", 0, false, true, true);
```

### Schematic grid alignment

The bridge API and `setDocumentSource()` do not reliably snap schematic geometry. On **every schematic edit**, read the active page's grid spacing and origin (or infer them from existing DRC-clean geometry) before placing or moving components, wires, net ports, flags, and labels. Snap every component anchor and electrical endpoint to that grid; connected endpoints must also have exactly matching coordinates. Before saving, check the coordinates of all newly created or moved objects against the grid instead of assuming the API snapped them. Do not hard-code one grid spacing for every project. After a bulk source edit, save and reopen the schematic page before the final `sch_Drc.check()` because the in-memory DRC may report stale off-grid warnings. Verify both the DRC and the exported netlist after reopening.

### Document State (CRITICAL)

**After creating a project, you MUST open it before operating on documents within it.**

When operating on documents, always verify:
1. **Project is opened** — Use `eda.dmt_Project.getCurrentProjectInfo()` to verify
2. **Correct document is active** — Use `eda.dmt_SelectControl.getCurrentDocumentInfo()` to check document type
3. **Document type matches API domain** — PCB APIs require active PCB document, SCH APIs require active Schematic document

```javascript
// WRONG: Assuming operation will work without checking document state
await eda.pcb_PrimitiveLine.create(...); // May fail if no PCB document is open

// CORRECT: Always verify document state first
const project = await eda.dmt_Project.getCurrentProjectInfo();
if (!project) {
  // If you just created a project, you MUST open it before any operations!
  return "Error: No project is currently opened. If you just created a project using dmt_Project.createProject(), you MUST call dmt_Project.openProject(projectPath) to open it first. You cannot operate on documents until a project is opened.";
}

const doc = await eda.dmt_SelectControl.getCurrentDocumentInfo();
if (doc?.documentType !== EDMT_EditorDocumentType.PCB) {
  return "Error: No PCB document is currently active. Please open a PCB document first.";
}

// Now safe to perform PCB operations
await eda.pcb_PrimitiveLine.create(...);
```

**Operating on the wrong document type will return errors or null results.** For example:
- Executing `PCB_*` APIs without an active PCB document (`documentType !== EDMT_EditorDocumentType.PCB`) → error/null
- Executing `SCH_*` APIs without an active Schematic document (`documentType !== EDMT_EditorDocumentType.SCHEMATIC_PAGE`) → error/null

### IFrame Context — Always Use `eda` Directly (CRITICAL)

When writing extension code that creates an iframe via `sys_IFrame.openIFrame()`, the JavaScript code inside the iframe's HTML can access the `eda` global **directly**. Do NOT use `window.parent.eda`.

**Why this matters:**
EasyEDA injects the `eda` object into the iframe's execution context automatically. Standard browser cross-frame patterns (`window.parent`, `parentWindow`, etc.) do NOT apply here and will fail.

```javascript
// WRONG: Using window.parent to reach parent frame's eda object
// This is a common mistake made by AI agents familiar with web iframe patterns
const project = await window.parent.eda.dmt_Project.getCurrentProjectInfo();

// CORRECT: eda is available directly in the iframe context
const project = await eda.dmt_Project.getCurrentProjectInfo();
```

**This applies to ALL code inside `sys_IFrame` iframes:**
- Extension UI panels loaded via `openIFrame()`
- Any HTML file inside the extension package displayed in an iframe

**Rule:** In EasyEDA extensions, whether code runs in the main context or inside an iframe created by `sys_IFrame`, always access the API through `eda.xxx` — never through `window.parent.eda` or any other parent frame accessor.

### Multi-Window Support

When multiple EasyEDA windows are connected to the bridge, you do NOT need to check window selection on every EDA operation. Only check when:
1. **First EDA operation** — Verify which window is active and tell the user
2. **EDA disconnected error** — If bridge returns an error about EDA being disconnected, ask user to select a new window

**Multi-window operations:**
```bash
# List all connected EDA windows
curl http://localhost:49620/eda-windows

# Select a specific window
curl -X POST http://localhost:49620/eda-windows/select \
  -H "Content-Type: application/json" \
  -d '{"windowId": "abc-123-def"}'

# Execute on specific window
curl -X POST http://localhost:49620/execute \
  -H "Content-Type: application/json" \
  -d '{"code": "return await eda.dmt_Project.getCurrentProjectInfo();", "windowId": "abc-123-def"}'
```

If only one EDA window is connected, it's automatically selected as active.

## Debugging Tips & Failure Strategies

### Troubleshooting

1. **Always check health first**: Scan ports 49620-49629 for `{"service":"easyeda-bridge"}`
2. **EDA not connected?**: Ensure bridge extension is loaded in EasyEDA. Download: https://jlc-ext.com/item/oshwhub/run-api-gateway
3. **Timeout errors**: Default 30s timeout. If timeout occurs:
   - Check if the correct project and document are opened (use `dmt_Project.getCurrentProjectInfo()`)
   - If no project is opened, use `dmt_Project.openProject(projectPath)` to open one
   - If no document is active, use `dmt_EditorControl.openDocument(docId)` to open the correct document type (PCB/Schematic)
   - If the document type is wrong (e.g., running PCB APIs on Schematic), switch to the correct document first
   - Complex operations may need code splitting
4. **Check return values**: Many methods return `null` on failure — always validate
5. **Layer numbers**: Use enums from `references/enums/` docs (e.g., `EPCB_LayerId`)
6. **EDA window disconnected**: If you get an error about a window being disconnected, use `GET /eda-windows` to check available windows and `POST /eda-windows/select` to switch to another window
7. **Permission errors**: All API interfaces are controlled by EDA's permission system. If a specific API consistently fails to execute (returns error or null) while other APIs work fine, and you've confirmed the call matches the documentation exactly, it may be **blocked by permissions** — not a code bug. The EDA client may restrict certain operations based on user license, project settings, or document state. Inform the user that the operation may require elevated permissions or a different EDA edition.
8. **Persistent errors?**: If you've verified the API call matches the documentation exactly, ruled out permission issues, and still encounter unexpected errors, consider reporting the issue through official EasyEDA support channels

### Failure Handling Rules

When developing extensions, follow these rules:

| Situation | Action |
|-----------|--------|
| API method does not exist in docs | **Stop immediately** — inform the user the API doesn't exist |
| Signature uncertain after reading docs | **Stop generation** — return to query step and re-read |
| Forbidden browser API detected | **Auto-replace** with `eda.sys_*` alternative |
| Menu ID conflict | Add prefix to differentiate (e.g., `my-plugin-home`, `my-plugin-sch`) |
| Permission blocked | Inform user — may require different EDA edition or license |

**Critical:** Never guess an API signature. If `references/classes/` doesn't document it, it doesn't exist for your use case.

## Workflow for AI Agent

When the user asks you to perform EDA operations:

### Recreating a schematic from a reference

#### 器件标注格式（本用户偏好）

- 仅对非常见器件（如电机驱动、降压、USB转串口等芯片或功能模组），后续原理图的器件名称和面向用户的器件描述按“封装 功能 关键参数”书写，例如 `SOP-8 H桥 3-18V 5A`、`SOT-23-5 降压 3.3V 1A`。位号单独显示。除非用户要求指定采购型号，不在这些标注中写厂家型号或供应商料号。
- 电阻、电容等常见通用元件继续按正常的数值、额定参数标注，不套用上述“封装 功能 关键参数”名称格式；电阻、电容仍从侧边常用库导入。非常见器件标注的封装以当前实际 Footprint 关联为准，保留真实库符号、封装和引脚映射，不为符合文字格式而替换器件。

When the user supplies a schematic to imitate, preserve its functional block layout, component placement relationships, wire paths, branches, and junctions wherever the requested circuit is unchanged. Use normal-sized symbols from the EasyEDA component library. Adjust the short wire segments next to pins to fit those library symbols; matching the reference does not mean enlarging symbols or tracing component artwork from the PDF.

Place actual library devices with their symbol, footprint, and pin-to-pad associations. Do not create traced symbols or substitute drawing primitives for components. Use generic resistor and capacitor devices from the sidebar common library and set their values; use the EasyEDA component library for the other components. Keep manufacturer-specific resistor/capacitor selections out unless explicitly requested or required by the circuit or PCB requirements below.

**封装来源硬性规则：禁止为项目器件新建或手工描摹封装。** 每个有 PCB 需求的器件必须直接关联嘉立创EDA系统库或立创商城/LCSC标准器件及其标准封装；替换器件时同时核对实际封装名称、库 UUID、引脚到焊盘映射和焊盘数量。原理图源文件和 PCB 源文件中不得留下仅由本次任务创建的自定义器件/封装定义；若标准库没有兼容器件，先报告缺口并停止静默自建。

Before delivery, verify the real schematic netlist and DRC, check the library footprint associations, and test updating the schematic to a PCB with the expected components, pads, and nets. A visually similar picture or a manually assigned net name does not establish connectivity or PCB compatibility. If a required device is unavailable, report the specific gap instead of silently replacing it with custom artwork.

For resistors and capacitors, use generic devices from the EasyEDA common library and specify only their resistance or capacitance values. For Schottky diodes and other common interchangeable components, also use generic devices from that library. Do not select a manufacturer, specific part number, LCSC ID, or package for these components unless the user requests it or the circuit, PCB, or BOM requirements make that selection necessary.

For components that need a specific part, such as connectors, prefer parts currently listed by LCSC and in stock. Among parts that meet the electrical and mechanical requirements, choose a lower-cost option. Check the current listing, stock, and price before recording the selection.

1. **Understand the task** — What domain? (PCB/SCH/LIB/Project)
2. **Verify document state** — Check `eda.dmt_Project.getCurrentProjectInfo()` and `eda.dmt_SelectControl.getCurrentDocumentInfo()`
3. **Confirm correct document type** — PCB operations need active PCB, SCH operations need active Schematic
4. **Look up API** — Read relevant class docs from `references/`
5. **Check types** — Read enum/interface docs for parameter types
6. **Write code** — Follow the execution context rules above
7. **Execute** — Send via `POST /execute` and check the result
8. **Iterate** — If errors occur, read error messages and adjust

When unsure about an API:
- Search `_quick-reference.md` for method names
- Read the specific class doc for detailed signatures and remarks
- Check interface docs for complex parameter types

## Session Management

### Detecting Topic Changes

The Bridge server consumes system resources while running. If the user has switched to a completely different topic (not related to EasyEDA/EDA/PCB/schematic) **3 consecutive times**, proactively ask if they want to close the Bridge:

> "I notice we've moved on from EasyEDA. The Bridge server is still running in the background. Would you like me to stop it to free up resources?"

**Do NOT close the Bridge automatically** — the user may switch back to EDA work later. Only ask, and close if they confirm.

### Closing the Bridge

If the user confirms they want to stop the Bridge:

```bash
# Find and stop the bridge process
for port in $(seq 49620 49629); do
  pid=$(lsof -ti :$port 2>/dev/null)
  if [ -n "$pid" ]; then
    kill $pid
    echo "Bridge stopped (PID: $pid, Port: $port)"
    break
  fi
done
```

## 走线转角与接头完整性（用户要求，2026-10-19）

- 无极性去耦电容先试转 180°，让电源／地端顺接芯片，缩短回路；调整后重布并复查。
- 晶振主线顺直，电容用短支路接入；禁止在焊盘处折返、绕线。
- 全板消除直角、锐角和锯齿；顺直接入焊盘，不留凸包、缩颈、碎线。

- **布线角度硬规则（用户要求，2026-10-31）**：所有斜向铜线必须是精确 45°；禁止任意其他斜率。串联路径的转角只能使用连续、等宽的 45° 倒角或圆弧，禁止 90° 直角、锐角、锯齿和为掩盖角度问题而加入的极短碎线。水平／垂直段可作为直线段，但与斜段的衔接必须保持明确、连续且端点精确相接。自动布线导回后逐段检查实际几何，不能只看 DRC 或截图。
- **器件重叠硬规则（用户要求，2026-10-31）**：布局和每次移动、旋转或更换封装后，必须按真实封装外形、焊盘范围和 courtyard 检查同面器件，禁止任何器件实体或 courtyard 重叠；同时检查异面器件的高度与焊接可达性。发现重叠必须调整器件位置／方向并重布受影响走线，不能隐藏丝印、删除 courtyard、缩放封装或用 DRC 忽略项掩盖冲突。完成布线后再次执行全板重叠检查，作为交付前硬门槛。

- 同层、同网络、相同线宽的串联线段应在中心线交点使用同一个端点坐标，水平／垂直线与45°斜线的衔接尤其需要核对。禁止依赖圆头边缘相交或搭接来代替规范接头；修正偏移接头造成的缩颈、侧边缺口、凸包和锯齿。DRC连通不代表接头质量合格。
- 对自动生成、裁剪、合并或精简过的走线，检查实际铜线几何，查找中心线未相接但线帽相交的串联接头、近距离悬空端点、极短残段及回折；串联转角以连续且等宽的45°转角或圆弧重建，变宽、焊盘连接和真实分支按其实际用途处理。不得仅删除短段或细化线宽来隐藏问题。
- 修正接头时同时保留真实分支、焊盘接入和过孔连接，并复查相邻网络间距。阻抗控制走线若需改变几何，应按其已确认的线宽／间距和参考面规则成对修正。保存后重铺铜，核验实际网表、DRC、完整连通性及代表区域放大图；检查应覆盖同一生成方式形成的重复通道，不能只修截图中的一处。

- 全板检查串联路径的直角和锐角，既检查单个折线内部，也检查分属不同图元的线段拼接处；主板、子板及同类重复通道均覆盖。优先用足够长度的45°倒角或圆弧修正，避免以极短碎线、锯齿或细化线宽掩盖直角。真实T形分支和焊盘／过孔接入应单独识别，不当作普通串联转弯盲目裁剪。

- 同时检查平行但错位的端点，包括省略短斜线后只靠圆头相交的阶梯接头；不能因两段方向平行、DRC显示连接就跳过。需要沿原路径重建连续中心线，并检查线宽过渡与支路，避免补上极短回折来代替规范连接。

- 新增或加长排针／更换封装后，按新焊盘的完整范围核查所有已有铜线，不能只检查新画或改过的线。连接器的非金属化定位孔按孔到铜的间距规则检查，不按普通贴片焊盘的较小间距代替；最终以保存后实际封装与原生DRC核验。

- 零长度或退化线段不能充当串联接头、焊盘或分支连接的证明。几何检查应排除这类伪连接；导入／保存可能丢弃退化图元，因此必须再次读取真实保存结果检查端点接续，不能只验证导入前的候选数据。
- **大电流电源/电机插座 GND 焊盘加粗热焊盘规则（用户要求，2026-12-05）**：对电源总输入、电机/驱动器供电等大电流接插件（XT60、5.08 mm 动力端子、大电流航插等）接入铺铜的 `GND` / 电源焊盘，禁止仅依赖默认 `10 mil` 细十字花焊盘。默认按**方案 A（显式加粗径向铜辐条 + 本地过孔群）**实施：在焊盘周边安全区布置 `2–4` 颗本地 `GND` 缝合过孔（`12/24 mil`），并从焊盘中心向每颗过孔拉出显式等宽径向铜线（XT60 用 `40 mil`、5.08 mm 动力端子用 `30 mil`，在铺铜所在层同步布置），并入实心铺铜以兼顾高载流与手工可焊性；注意 `eda.pcb_PrimitivePad.modify({ heatWelding })` 对封装内焊盘以及改写 `DEFAULT` 模板下的 `copperRegion` 规则在嘉立创EDA 保存重开后会静默回退，必须使用显式加粗铜线 + 重铺铜 + 保存重开后实测回读与 `DRC=0` 确认永久生效。
- **默认添加泪滴（用户要求，2026-12-04）**：完成全部布线、铺铜和走线几何修正后，在最终保存重开与交付前默认给全板添加泪滴，并复查添加泪滴后的原生 DRC 与焊盘/过孔间距。

## Freerouting 自动布线流程（用户指定）

- PCB 需要整体布线时，优先使用 **Freerouting** 做初始自动布线：在 EasyEDA 中先完成器件布局、板框、网络和布线规则，导出 Specctra DSN，调用 Freerouting 生成 SES，再导回同一个 EasyEDA PCB 工程。不得因为自动布线方便而新建、复制或另存一个工程版本。
- Freerouting 只负责普通信号的候选路径。晶振回路、USB／高速差分、受控阻抗网络、敏感模拟采样、电源大电流路径和用户明确指定的网络，必须按已确认的层、线宽、间距、回流和布局要求预留或手工布线；缺少阻抗工艺参数时不得交给自动布线器。
- 导入 SES 后必须以 EasyEDA 保存后的实际铜线为准，逐网检查网络完整连通、焊盘／过孔接入、同层不同网间距、板框和铜皮；自动布线结果不能仅凭 SES 文件、网络名称或画面外观视为合格。
- Freerouting 产生的 90° 直角、锐角、锯齿、极短碎段、错位端点、回折和不必要的过孔，导回后必须在 EasyEDA 中清理。串联路径优先重建为连续等宽的 45° 转角或圆弧，中心线端点要精确相接；真实 T 形分支、焊盘入口和过孔接入要保留并单独复核。
- 自动布线后重新铺铜，保存并重开 PCB，再运行原生 DRC 和网表比较；若导回结果出现连接错误、关键网络断线、阻抗规则失效或不可接受的间距问题，回退到导入前快照，调整规则或手工修正后再导入，不以降低规则或隐藏 DRC 标记作为修复。
- 交付记录中注明 Freerouting 的输入规则、未交给自动布线的特殊网络、导入后的人工修正以及 EasyEDA 保存重开后的最终 DRC；Freerouting 不替代 EasyEDA 的最终电气和几何核验。

## PCB 完成后的专项自检（用户要求，2026-10-31）

- 每次 PCB 画完、自动布线导回后，以及最终保存并重开后，必须自动执行一次全板专项自检；不能只看截图、网络名称或 DRC 数量。先确认工程 UUID、实际器件／焊盘／网络数量，再保存只读源快照并记录检查结果。
- **基础电气与几何**：运行 EasyEDA 原生 DRC，逐网核对原理图网表、焊盘／过孔接入、悬空端点、零长度线、错位接头、同层异网间距、板框尺寸和铜皮状态。复查所有斜向线段必须为精确 45°，转角使用 45°倒角或圆弧；检查器件实体、焊盘、courtyard、板边和异面高度，禁止器件重叠或超出板框。
- **高速网络**：从原理图、接口类型、网络命名和器件数据手册识别 USB、以太网、存储器、时钟及其他高速网络；逐段检查参考平面连续、回流路径、换层过孔、分支／残桩、连接器和保护器件处的几何突变。没有识别到高速网络时，也要在记录中写明“未发现需按高速规则处理的网络”，不能跳过识别。
- **差分网络**：确认每一对差分线的正负端、同层、线宽、边缘间距、并行长度、转角、过孔和长度差；检查器件扇出和连接器处的分离段，不以“看起来平行”或 DRC 通过代替实际几何核验。没有差分对时明确记录。
- **阻抗控制**：对需要控阻抗的单端／差分网络，核对实际叠层、参考层、线宽、间距、阻焊和铜厚是否与板厂计算或确认资料一致，并检查全路径是否存在变宽、跨分割、参考面中断和不必要过孔。缺少板厂参数时标记为“阻抗未确认”，不得把默认规则、估算值或 DRC 通过写成阻抗合格。
- **晶振与敏感模拟**：检查晶振、负载电容和芯片引脚的相对位置、走线长度、层、过孔、支路和接地回路；晶振信号不得交给普通自动布线，附近按真实 `NO_POURS` 约束检查。对 ADC、传感器采样、基准和高阻节点检查短路径、回流、地隔离、串扰和电源去耦，不能只核对网络名。
- **电源与热路径**：核对输入、电源大电流、开关节点和地回路的线宽、过孔并联、焊盘接入、热焊盘和去耦位置；检查大电流电源/电机插座（XT60、5.08 mm 端子等）接入铺铜的 `GND` 焊盘是否已按方案 A 布置显式加粗径向铜辐条（`30–40 mil`）与本地缝合过孔群而非仅保留默认 `10 mil` 细花焊盘；检查电源网络没有被细线或孤立铜皮卡住，并复查铜皮重铺后的实际连接和孤岛。
- **线宽一致性与 R/C/L 禁穿检查**：核查全板每条连续走线（非焊盘/过孔连接点）是否存在中途线宽突变，禁止靠缩颈挤过相邻焊盘（应绕路或换层）；核查所有表贴电阻、电容、电感（R/C/L）本体两焊盘正下方的器件所在表层，确认无铜线或过孔穿过。
- **BOM 与 SMT 实时库存核验**：交付前用最新 BOM 复查全部贴片料号的嘉立创 SMT `stockCount`、`canPresaleNumber`、`componentLibraryType`/`preferredComponentFlag`（基础库/免换料费）与参考单价；确认无 `stockCount=0`、非 SMT 或 `C99000xxxx` 占位料号（若无现货仅剩预售余量须明确标出），贴片阻容尽量 100% 归并基础库，并注明收费扩展料种数与建议手焊/DNP 的直插器件。
- **交付前门槛**：交付前必须运行 `node tools/easyeda-helper.mjs health --window <id>` 并核实 `preDeliveryGate.passed === true`（`drcErrorCount === 0`、`sharpCornerAudit.nonPadViaSharpCornerCount === 0`、`sharpCornerAudit.hairpinCount === 0`、`sharpCornerAudit.microSegmentCount === 0`），完成全板泪滴添加并复查，且保存重开后实际核验；无法确认的高速、差分、阻抗或晶振要求要在交付记录中列出网络、缺失参数和剩余风险，不得用“DRC=0”掩盖未完成的专项核验。
