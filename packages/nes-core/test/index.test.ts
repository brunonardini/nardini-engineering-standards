import { expect, test } from 'vitest';
import { engineVersion } from '../src/index.js';
import metadata from '../package.json' with { type: 'json' };
test('reports release metadata', () => { expect(engineVersion).toBe(metadata.version); });
