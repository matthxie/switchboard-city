// The plugin indexes (worlds/index.js, ...) are generated and gitignored. Import this FIRST in a test that loads the
// world registry, so a direct `node --test <file>` works in a fresh clone (npm's `pretest` is bypassed then).
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeIndexes } from '../plugins-index.mjs';

writeIndexes(resolve(dirname(fileURLToPath(import.meta.url)), '../..'));
