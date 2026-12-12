# @nardini/nes-cli

## 0.5.0

### Minor Changes

- 2ae1d70: Discover adoption choices from validated read-only proposals so the CLI offers only actions that change project or scoped artifact files. Omit satisfied, unsupported and conflicting operations; report assessed automatic compliance separately from outstanding reviews. Exit without writing a plan when no actions remain, and save empty selections only with explicit output.
- 2ae1d70: Provide detached structured application previews while preserving existing text callbacks. Show compact scoped file lists with operation markers and unique review notes in apply and install, expose complete diffs through --diff, and report completed operation counts followed by manual instructions after success.
- 2ae1d70: Ask for a temporary plan directory with .nes/ suggested, default unattended plans to that directory, and support --directory or an exact --output. Check the project .gitignore when .nes/ is used and offer a separately approved /.nes/ rule, with --add-to-gitignore for unattended approval. Save documents and new directories with private permissions, reject unsafe destinations, restore prior ignore content on failure, and leave Git staging and application checks unchanged.
- 2ae1d70: Apply reviewed TypeScript Adoption Plans with validated destinations, hash preconditions, exact previews, explicit approval, dry runs and rollback on write failure. Install individual TypeScript skills, rules and development libraries through the same planning and application flow. Suggest the saved plan's apply command after generation and document the supported behavior and limitations.

### Patch Changes

- 2ae1d70: Document cyan as the consistent color for runnable command suggestions in CLI output, allowing bright cyan for stronger contrast and preserving standalone copyable commands and the terminal color policy.
- 2ae1d70: Separate command output from surrounding terminal content with leading and trailing blank lines. Highlight the saved plan's apply command on a standalone, copyable line and remove the obsolete message that plan application is unavailable.
- 2ae1d70: Split actionable adoption integration coverage into independent per-choice tests so CLI subprocess startup does not accumulate against a single test timeout in CI. Preserve full plan and dry-run coverage without raising the default timeout.
- 2ae1d70: Make the plan's next step explicit, explain diff preview and confirmation, and omit the apply suggestion when no project or agent artifact files would change.
- Updated dependencies [2ae1d70]
- Updated dependencies [2ae1d70]
- Updated dependencies [2ae1d70]
- Updated dependencies [2ae1d70]
  - @nardini/nes-core@0.5.0
  - @nardini/nes-gates@0.1.3

## 0.4.0

### Minor Changes

- dad3486: Replace the top-level `nes validate <domain>` command with `nes doctor <domain> --check`.
  Add interactive TypeScript adoption planning, explicit unattended selections, scoped
  agent artifacts and a validated Adoption Plan contract. Plans propose changes only;
  application and individual artifact installation remain separate future commands.

### Patch Changes

- dad3486: Present generated plans as a readable summary instead of full file diffs, with a
  highlighted output path, change totals, explicit artifact destinations and grouped
  review notes. Respect NO_COLOR and keep redirected output free of ANSI styling.
  Label file actions as WILL CREATE, WILL MODIFY or WILL DELETE, and present planned
  changes before project details, totals, the saved plan path and review notes.
- dad3486: Check for an existing plan output before scanning the project or prompting for
  choices. Report a clear destination error while retaining exclusive creation to
  prevent overwrites if another process creates the file during planning.
- Updated dependencies [dad3486]
  - @nardini/nes-core@0.4.0
  - @nardini/nes-gates@0.1.2

## 0.3.1

### Patch Changes

- 49f905c: Add a package README with installation, usage and guarantees, shown on the npm package page.
- Updated dependencies [49f905c]
  - @nardini/nes-core@0.3.1
  - @nardini/nes-gates@0.1.1

## 0.3.0

### Minor Changes

- 8a510c0: Add `nes doctor <domain>` and `nes validate <domain>` (with `--registry`,
  `--category`, `--format text|json` and `--output`), `nes requirements list|show`,
  and `nes report validate`. `validate` exits 2 when non-compliant and 3 when
  undetermined; unknown domains and categories exit 64. The TypeScript gates ship
  with the CLI.

### Patch Changes

- 0e75d1b: Help output lists the planned `apply` command, which applies a reviewed Change
  Plan. Like every consumer command, it still fails with a usage error until
  implemented.
- Updated dependencies [0e75d1b]
- Updated dependencies [8a510c0]
- Updated dependencies [61b831a]
  - @nardini/nes-core@0.3.0
  - @nardini/nes-gates@0.1.0

## 0.2.0

### Minor Changes

- 782a4b6: Invalid invocations now exit 64 (`EX_USAGE`) instead of 1, keeping usage errors
  distinct from operational failure (1), non-compliance (2) and undetermined
  compliance (3). The CLI now supports Node.js 24 or later, and published builds
  start from a clean `dist/` without source maps.

### Patch Changes

- 782a4b6: Use Commander for argument parsing, generated help, and usage errors, and picocolors
  for terminal-aware output styling. Preserve help and engine version reporting;
  unsupported invocations continue to fail with exit code 1 and now use Commander's
  diagnostics. Redirected output and NO_COLOR output remain free of ANSI styling.
- 671c690: Help output lists the planned consumer commands (doctor, validate, install, fix,
  requirements, report and skills) instead of the superseded init, sync, update and
  list. Every consumer command still fails with a usage error until implemented.
- Updated dependencies [782a4b6]
  - @nardini/nes-core@0.2.0

## 0.1.0

### Minor Changes

- 6bf7bee: Establish the unreleased engine foundation and deterministic Registry packaging.

### Patch Changes

- Updated dependencies [6bf7bee]
  - @nardini/nes-core@0.1.0
