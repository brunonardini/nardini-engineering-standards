---
"@nardini/nes-cli": patch
---

Split actionable adoption integration coverage into independent per-choice tests so CLI subprocess startup does not accumulate against a single test timeout in CI. Preserve full plan and dry-run coverage without raising the default timeout.
