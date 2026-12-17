// The option parser of the plugin commands (npm run new, plugin, preview, mod).
//
// `npm run new world x --extends y --skin-only` without `--`: npm keeps those options for itself and hands them over
// as npm_config_* variables, so they are read from there too. npm takes `--extends` as a bare switch and leaves its value
// as a loose word after the expected positionals: that word is the value.

const npmKey = k => `npm_config_${k.replace(/-/g, '_')}`;

/**
 * @param {string[]} argv
 * @param {{ values?: string[], flags?: string[], positionals?: number }} spec   options that take a value, switches, and
 *   how many positionals the command expects (loose words after them are values npm split off)
 * @param {string} usage   appended to every error
 * @param {Record<string, string|undefined>} [env]
 * @returns {{ opts: Record<string, string|true>, positional: string[] }}
 */
export function parseArgs(argv, { values = [], flags = [], positionals = Infinity } = {}, usage = '', env = process.env) {
  const opts = {}, positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { positional.push(a); continue; }
    const k = a.slice(2);
    if (flags.includes(k)) { opts[k] = true; continue; }
    if (!values.includes(k)) throw new Error(`unknown option ${a}\n${usage}`);
    if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) throw new Error(`${a} needs a value\n${usage}`);
    opts[k] = argv[++i];
  }
  if (env?.npm_lifecycle_event) {
    for (const k of flags) if (opts[k] == null && env[npmKey(k)] === 'true') opts[k] = true;
    for (const k of values) {
      const v = env[npmKey(k)];
      if (opts[k] != null || v == null || v === '') continue;
      if (v !== 'true') opts[k] = v;
      else if (positional.length > positionals) opts[k] = positional.splice(positionals, 1)[0];
    }
  }
  return { opts, positional };
}
