# Hardware & EasyEDA Pro Agent Guardrails

Drop-in ruleset for AI coding agents working on schematics, BOMs, and PCBs in **EasyEDA Pro (嘉立创EDA专业版)**.

## 1. Skill-First Routing (Progressive Disclosure) & Active Window Verification
- Keep global context lean by loading domain skills on demand:
  - **EasyEDA / PCB / Schematic / BOM / JLCPCB SMT**: Read the relevant skill files under `skills/` (`easyeda-api`, `easyeda-eprj3`, `easyeda-schematic-net-fanout`) BEFORE acting.
  - **Troubleshooting / Fault Isolation**: Read [`skills/troubleshooting-rules/SKILL.md`](skills/troubleshooting-rules/SKILL.md) BEFORE proposing measurements, diagnostics, or fault-isolation steps.
- Prefer `node tools/easyeda-helper.mjs <subcommand>` for bridge discovery (`status`), explicit-window execution (`exec`), pre/post-edit PCB `snapshot`/`diff`, single-RPC `health` checks, offline `eprj3-info`, and `import-netlist`.
- Never trust cached ports or window IDs. Always verify `service === "easyeda-bridge"` on ports `49620–49629`, confirm the target project's UUID via `eda.dmt_Project.getCurrentProjectInfo()`, and pass `--window <windowId>` explicitly on every call.
- Edit the existing project in place; never fork duplicate "final"/"delivery" project copies for routine fixes.

## 2. Component Sourcing & Live JLCPCB SMT Verification
- Import every symbol, footprint, and device **strictly from LCSC (立创商城) or EasyEDA built-in libraries**. Never script-generate or manually draw custom symbols/footprints for project parts; if no stock library part fits, stop and report the gap to the user.
- Prefer low-cost common parts and lean circuits without unrequested defensive over-protection (no speculative TVS, ESD arrays, fuses, reverse-polarity MOSFETs, or redundant clamps unless justified and approved).
- Before locking BOM / SMT parts, query live JLCPCB SMT public inventory via:
  - `POST https://jlcpcb.com/api/overseas-pcb-order/v1/shoppingCart/smtGood/selectSmtComponentList` with `{"keyword":"...","pageSize":30,"currentPage":1}` (no login or CAPTCHA required).
  - Inspect `componentCode`, `stockCount`, `canPresaleNumber`, `componentLibraryType` (`base` vs `expand`), `preferredComponentFlag` (filter client-side — the endpoint does not filter server-side), and `componentPrices`.
  - Never automate CAPTCHAs or slider challenges on web portals.
- Consolidate SMD resistors and capacitors to 100% Basic (`base`) parts where possible; prioritize in-stock Basic/Preferred (¥0 feeder fee) parts; avoid `stockCount=0`, non-SMT parts, placeholder `C99000xxxx` IDs, and rare high-feeder-fee values. Mark THT connectors for hand-solder / DNP by default unless assembly is requested.
- When resolving parts via `eda.lib_Device.getByLcscIds()`, batch 3–4 IDs per call to avoid timeouts, and verify `eda.lib_Device.get(uuid, libUuid)` returns non-null before placing to prevent client hangs on invalid library UUIDs.

## 3. PCB Geometry, Impedance & DFM Hard Rules
- **Coordinate units**: PCB API uses `1 mil`; Schematic API uses `10 mil` (`0.01 inch`). Always verify units before batch geometry edits.
- **Uniform trace width**: Maintain consistent trace width along each route/branch. Never neck down mid-trace to squeeze past an adjacent pad — detour or change layers instead. Width transitions belong only at pads, vias, or branch nodes.
- **No component-side routing under R/C/L bodies**: Never route traces or place vias on the component-mounting surface layer underneath SMD resistor, capacitor, or inductor bodies between their pads.
- **Routing angles & joints**: Use exact 45° / `≥ 135°` chamfers or arcs for turns; eliminate 90° and acute (`< 125°`) trace bends, unnecessary detours/humps, hairpins/foldbacks, `< 4 mil` micro-chamfer blobs, zero-length/degenerate segments, and offset-endpoint stair-steps. Check real geometry after auto-routing (Freerouting DSN/SES) rather than relying solely on DRC.
- **Controlled impedance & default 4-layer stackup**: Default 4-layer JLCPCB stackup is `JLC04161H-7628` (`1.59 mm`, `7628×1` PP=`0.2104 mm`, 90 Ω USB diff ≈ `9.7 mil` W / `6 mil` S; 50 Ω L1/L2 = `13.8 mil` W1); keep differential pairs via-free on one layer whenever topologically possible. Keep impedance-controlled nets unrouted until target impedance, stackup, dielectric thickness, reference plane, and copper weight are confirmed against fab data. Do not hand controlled-impedance or crystal nets to an unconstrained auto-router.
- **High-current connector thermal pads**: For high-current power/motor connectors (e.g., XT60, 5.08 mm power terminals) on poured `GND`/power planes, add 2–4 local `12/24 mil` stitching vias and explicit wide radial copper spokes (`40 mil` for XT60, `30 mil` for 5.08 mm terminals) rather than relying solely on thin default `10 mil` thermal reliefs (or `heatWelding`/`DEFAULT` `copperRegion` overrides that can revert on reopen).
- **Crystal keepouts**: Place load capacitors close between the crystal and IC pins; apply true `NO_POURS` keepouts (not `NO_WIRES`/`NO_COMPONENTS`) on affected copper layers and verify ground return continuity after repouring.
- **Component clearance**: Verify real bodies, courtyards, and assembly height on both sides; zero same-side overlaps.

## 4. Verification & Delivery Gate
- Capture a read-only baseline snapshot (`snapshot`) before edits and run `diff` afterward.
- After programmatic copper/via edits or auto-router SES import, always **save → close & reopen the PCB → repour all affected copper pours → save** before trusting native `eda.pcb_Drc.check(true, true, true)` (clears stale connectivity caches).
- Add teardrops before final delivery, run `node tools/easyeda-helper.mjs health --window <id>`, and require `preDeliveryGate.passed === true` (`drcErrorCount === 0`, `sharpCornerAudit.nonPadViaSharpCornerCount === 0`, `hairpinCount === 0`, and `microSegmentCount === 0`).
- Never equate `DRC = 0` or visual screenshots with verified netlist parity, controlled impedance, or Gerber cleanliness — verify actual schematic-to-PCB netlists and final exported Gerber layers.
