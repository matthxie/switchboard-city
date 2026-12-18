// The plugin kinds: the ONE place that says what a kind of extension is (docs/plugins.md). Every plugin tool reads this
// table: the index (tools/plugins-index.mjs), the boundary lint (tools/mod-lint.mjs), `npm run new`, `npm run plugin`
// and `npm run preview`. Add a kind = one entry here, its folder, its template and (when it needs one) a module in
// tools/plugins/ with its validator and preview plan. This file imports no package code, so the lint can read it.
import * as world from './plugins/world.mjs';
import * as adapter from './plugins/adapter.mjs';
import * as overlay from './plugins/overlay.mjs';

/** A simple plugin id: lower-case letters, digits and "-", starting with a letter. */
export const SIMPLE_ID = { re: /^[a-z][a-z0-9-]*$/, help: 'Use lower-case letters, digits and "-", starting with a letter (for example: my-product).' };

/**
 * @typedef {object} Kind
 * @property {string} kind        the name on the command line: npm run new -- <kind> <id>
 * @property {string} folder      the plugins live in <folder>/<id>/ (folders starting with _ or . are not plugins)
 * @property {string} entry       the file of a plugin that the index imports
 * @property {'array'|'byId'} index   <folder>/index.js exports [default, ...] (array) or { id: default } (byId)
 * @property {string} template    the folder `new` copies (<folder>/<template>/)
 * @property {string} templateId  the id written in the template; `new` replaces it, check expects it in the template
 * @property {{ re: RegExp, help: string } | null} id   the id rule of a new plugin; null: the kind's scaffold checks it
 * @property {{ mod?: boolean, contractOnly?: boolean, pure?: boolean, engineImport?: string }} lint   boundary rules
 *   (tools/mod-lint.mjs) for <folder>/<id>/ besides L4 and L5, which hold for every kind. mod: rules M1-M7 (a world);
 *   contractOnly: L3 (only contract/index.js and own files); pure: M5 and M7 (no clock, random or I/O); engineImport: the one engine file that may import <folder>/index.js (E1)
 * @property {'world'|'overlay'|'source'} picture   how it changes a render. world: render option `world: id`; overlay:
 *   render option `overlays: [{ id, options }]`; source: it turns its own input into the snapshot that is rendered
 * @property {boolean} gallery    a row per plugin in `npm run gallery`
 * @property {string} tests       the folder of a plugin's own tests (<folder>/<id>/<tests>/*.test.mjs)
 * @property {string|null} fixtures   the folder of a plugin's own sample data (<folder>/<id>/<fixtures>/*.json)
 * @property {string[]} newOptions    the options `npm run new -- <kind> <id>` takes
 * @property {((id: string, opts: object) => Promise<string>) | null} scaffold   a kind-specific `new`; null: copy the
 *   template and replace templateId with the id in every file
 * @property {(id: string, opts?: object) => Promise<{ ok: boolean, problems: string[], lines: string[] }>} validate
 * @property {(id: string, opts?: object) => Promise<{ variant: object, base: { label: string, render: object } | null,
 *   fixtures?: string[] | null, scenes?: object[] }>} previewPlan   what `npm run preview` renders: render options with the
 *   plugin (variant) and without (base; null = no comparison), on the engine fixtures (fixtures: names, null = all) or
 *   on the plugin's own scenes
 */

/** @type {Kind[]} */
export const KINDS = [
  {
    kind: 'world', folder: 'worlds', entry: 'index.js', index: 'array', template: '_template', templateId: world.TEMPLATE_ID,
    id: null, lint: { mod: true, engineImport: 'engine/mod/registry.js' }, picture: 'world', gallery: true,
    tests: 'test', fixtures: null, newOptions: ['extends', 'skin-only'],
    scaffold: world.scaffold, validate: world.validate, previewPlan: world.previewPlan,
  },
  {
    kind: 'adapter', folder: 'adapters', entry: 'index.js', index: 'byId', template: '_template', templateId: '__ID__',
    id: SIMPLE_ID, lint: { contractOnly: true, pure: true }, picture: 'source', gallery: false,
    tests: 'test', fixtures: 'fixtures', newOptions: [],
    scaffold: null, validate: adapter.validate, previewPlan: adapter.previewPlan,
  },
  {
    kind: 'overlay', folder: 'overlays', entry: 'index.js', index: 'byId', template: '_template', templateId: '__ID__',
    id: SIMPLE_ID, lint: { contractOnly: true, pure: true }, picture: 'overlay', gallery: true,
    tests: 'test', fixtures: 'fixtures', newOptions: [],
    scaffold: null, validate: overlay.validate, previewPlan: overlay.previewPlan,
  },
];

export const kindNames = () => KINDS.map(k => k.kind);

/** The kind named `name` (or whose folder is `name`). Throws with the known kinds. */
export function getKind(name) {
  const k = KINDS.find(x => x.kind === name || x.folder === name);
  if (!k) throw new Error(`unknown kind ${JSON.stringify(name)}; kinds: ${kindNames().join(', ')}`);
  return k;
}

/** The kind that owns a top-level folder, or undefined. */
export const kindOfFolder = folder => KINDS.find(k => k.folder === folder);
