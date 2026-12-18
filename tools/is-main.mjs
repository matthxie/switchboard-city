// Is this module the one node was started with? Compares real paths, so a tool run through a symlink (npm's linked
// node_modules/<pkg>, a linked checkout, macOS /tmp -> /private/tmp) still runs instead of exiting 0 having done nothing.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

/** @param {string} metaUrl  the caller's import.meta.url */
export function isMain(metaUrl) {
  const argv1 = process.argv[1];
  if (!argv1) return false;
  try { return fs.realpathSync(argv1) === fs.realpathSync(fileURLToPath(metaUrl)); } catch { return false; }
}
