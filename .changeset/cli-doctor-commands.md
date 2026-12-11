---
"@nardini/nes-cli": minor
---

Add `nes doctor <domain>` and `nes validate <domain>` (with `--registry`,
`--category`, `--format text|json` and `--output`), `nes requirements list|show`,
and `nes report validate`. `validate` exits 2 when non-compliant and 3 when
undetermined; unknown domains and categories exit 64. The TypeScript gates ship
with the CLI.
