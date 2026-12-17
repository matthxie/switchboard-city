// `npm run new-adapter <id>`: copies adapters/_template to adapters/<id>, replaces __ID__ with the id, then regenerates
// the plugin indexes. Refuses a bad id or an existing folder and says what to do.
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeIndexes } from '../tools/plugins-index.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ID = /^[a-z][a-z0-9-]*$/;

function walk(dir, fn) {
  for (const n of readdirSync(dir)) {
    const f = join(dir, n);
    if (statSync(f).isDirectory()) walk(f, fn); else fn(f);
  }
}

/** Creates adapters/<id> under root. Throws an Error whose message says what to do. */
export function newAdapter(id, root = ROOT) {
  if (!id) throw new Error('missing id. Run: npm run new-adapter <id>   (for example: npm run new-adapter my-product)');
  if (!ID.test(id)) throw new Error(`bad id "${id}". Use lower-case letters, digits and "-", starting with a letter (for example: my-product).`);
  const from = join(root, 'adapters', '_template'), to = join(root, 'adapters', id);
  if (existsSync(to)) throw new Error(`adapters/${id} already exists. Pick another id, or edit that folder.`);
  cpSync(from, to, { recursive: true });
  walk(to, f => {
    const text = readFileSync(f, 'utf8');
    if (text.includes('__ID__')) writeFileSync(f, text.replaceAll('__ID__', id));
  });
  writeIndexes(root);
  return to;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const dir = newAdapter(process.argv[2]);
    console.log(`created ${dir}\nnext: edit adapters/${process.argv[2]}/index.js, then run: node --test adapters/${process.argv[2]}`);
  } catch (e) {
    console.error(`new-adapter: ${e.message}`);
    process.exit(1);
  }
}
