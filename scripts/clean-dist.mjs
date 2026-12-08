// Remove previous build output so packed tarballs never contain modules deleted from source.
import { rm } from 'node:fs/promises';
await rm('dist', { recursive: true, force: true });
