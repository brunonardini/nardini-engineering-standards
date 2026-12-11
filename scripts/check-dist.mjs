// Engine packages are packed in parallel by `changeset pack`. Rebuilding in
// prepack would let one package delete its dist/ while a dependent compiles
// against it, so release preparation builds the workspace once beforehand and
// prepack only refuses to pack a package that was never built.
import { readdir } from 'node:fs/promises';
const entries = await readdir('dist').catch(() => []);
if (!entries.length) {
  console.error('dist/ is missing or empty. Run `pnpm build` at the repository root before packing.');
  process.exit(1);
}
