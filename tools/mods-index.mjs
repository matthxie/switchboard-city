// Compat shim (deprecated): Agentville's tools/mods-index.mjs names, over the package's worlds/ plugin index
// (tools/plugins-index.mjs). Kept so scripts and branches written against the old names keep working.
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listPluginDirs, renderIndex, writeIndexes } from './plugins-index.mjs';

/** World folder names under <root>/worlds (was <root>/mods). */
export const listModDirs = root => listPluginDirs(root, 'worlds');
/** The exact text of worlds/index.js. */
export const renderModsIndex = root => renderIndex(root, 'worlds');
/** Writes the plugin indexes; returns true when worlds/index.js changed. */
export const writeModsIndex = root => writeIndexes(root).includes('worlds');

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  console.log(writeModsIndex(root) ? 'worlds/index.js updated' : 'worlds/index.js up to date');
}
