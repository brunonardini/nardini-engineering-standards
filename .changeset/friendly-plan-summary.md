---
"@nardini/nes-cli": patch
---

Present generated plans as a readable summary instead of full file diffs, with a
highlighted output path, change totals, explicit artifact destinations and grouped
review notes. Respect NO_COLOR and keep redirected output free of ANSI styling.
Label file actions as WILL CREATE, WILL MODIFY or WILL DELETE, and present planned
changes before project details, totals, the saved plan path and review notes.
