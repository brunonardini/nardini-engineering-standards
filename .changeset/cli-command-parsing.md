---
"@nardini/nes-cli": patch
---

Use Commander for argument parsing, generated help, and usage errors, and picocolors
for terminal-aware output styling. Preserve help and engine version reporting;
unsupported invocations continue to fail with exit code 1 and now use Commander's
diagnostics. Redirected output and NO_COLOR output remain free of ANSI styling.
