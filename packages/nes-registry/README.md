# @nardini/nes-registry

The distributed content of [Nardini Engineering Standards](https://github.com/brunonardini/nardini-engineering-standards)
(NES): engineering standards, agent rules, agent skills and quality-gate
definitions, packaged with a SHA-256 manifest.

```bash
npm install --global @nardini/nes-cli @nardini/nes-registry
nes doctor typescript --registry "$(npm root --global)/@nardini/nes-registry/dist"
```

Until the CLI downloads Registry content itself, pass this package's `dist`
directory to `--registry`.

## Contents

- `dist/artifacts/`: the canonical `standards/`, `rules/`, `skills/` and
  `quality-gates/` content, byte for byte.
- `dist/manifest.json`: every artifact path, sorted, with the SHA-256 hash of its
  bytes. The CLI verifies these hashes before using any content.

TypeScript includes `standards/typescript/tooling.json`, exact default versions
for missing development dependencies proposed by `nes plan typescript`. The
planner treats it as bounded data and preserves dependencies already declared by
the project. Skills and rules can be selected as scoped artifacts in a plan;
generating a plan does not install them.

Builds are deterministic: paths use `/`, and neither timestamps nor absolute paths
enter the manifest. The manifest is an internal packaging format, not a stable
consumer contract.

The Registry is data only. It never supplies executable code, and its version is
independent of the engine version.

## License

[MIT](https://github.com/brunonardini/nardini-engineering-standards/blob/main/LICENSE)
