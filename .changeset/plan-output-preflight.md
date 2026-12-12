---
"@nardini/nes-cli": patch
---

Check for an existing plan output before scanning the project or prompting for
choices. Report a clear destination error while retaining exclusive creation to
prevent overwrites if another process creates the file during planning.
