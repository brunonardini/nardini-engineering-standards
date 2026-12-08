---
"@nardini/nes-cli": minor
---

Invalid invocations now exit 64 (`EX_USAGE`) instead of 1, keeping usage errors
distinct from operational failure (1), non-compliance (2) and undetermined
compliance (3). The CLI now supports Node.js 24 or later, and published builds
start from a clean `dist/` without source maps.
