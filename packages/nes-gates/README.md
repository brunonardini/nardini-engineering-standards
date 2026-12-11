# @nardini/nes-gates

The trusted checks of [Nardini Engineering Standards](https://github.com/brunonardini/nardini-engineering-standards)
(NES). Each standard domain has its own subpath export, for example
`@nardini/nes-gates/typescript`, with the checks and applicability conditions
that the [`nes` CLI](https://www.npmjs.com/package/@nardini/nes-cli) runs.

Most people use these checks through the CLI and do not need to install this
package directly.

## Guarantees

- Checks read project files as data with pinned parsers. They never import or
  execute project code and never write.
- A check that cannot read what it needs reports an unresolved result, never a
  pass.
- Registry content only names checks. Executable code comes only from this
  package, never from the Registry.

## Domains

| Subpath | Standard |
| --- | --- |
| `@nardini/nes-gates/typescript` | TypeScript Engineering Standard (`typescript`, alias `ts`) |

## License

[MIT](https://github.com/brunonardini/nardini-engineering-standards/blob/main/LICENSE)
