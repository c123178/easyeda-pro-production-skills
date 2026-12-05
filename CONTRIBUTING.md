# Contributing / 贡献指南

Welcome! Contributions that make AI-assisted PCB and schematic workflows in **EasyEDA Pro (嘉立创EDA专业版)** safer, more deterministic, and closer to manufacturing reality are very welcome.

欢迎提交 PR 或 Issue，分享经过实测验证的嘉立创EDA专业版与制板/贴片经验。

## What We Most Value / 重点欢迎的贡献

1. **Verified Fab Stackups & Impedance Evidence**
   - Include fab name, stackup ID, copper/prepreg thicknesses, dielectric constant model, reference plane, solder-mask assumptions, and raw solver inputs/outputs (like `skills/easyeda-api/references/jlc-7628-50ohm-evidence.json`).
   - Do not submit unverified rule-of-thumb widths as fab-confirmed impedance.
2. **JLCPCB / LCSC SMT & EasyEDA API Pitfalls**
   - Document reproducible client behaviors, API quirks, parameter shapes, or library selection edge cases observed on a specific EasyEDA Pro client version.
3. **Helper CLI Improvements (`tools/easyeda-helper.mjs`)**
   - Keep `tools/easyeda-helper.mjs` **zero-dependency** (Node.js built-ins only, Node 18+).
   - Support cross-platform paths and environment overrides (`EASYEDA_BRIDGE_SERVER`, `EASYEDA_TMP_DIR`).

## Pre-PR Checklist / 提交前自检

Before opening a pull request:
- Remove any local absolute paths, personal usernames, private project UUIDs, or API tokens.
- Run the repository verification gate:
  ```bash
  node tools/verify-repo.mjs
  ```
- Ensure all Markdown links, YAML skill frontmatters, and `.claude-plugin/marketplace.json` remain valid.
