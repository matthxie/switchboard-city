// A host installs this package from git with scripts off (Agentville's mods CI runs `npm ci --ignore-scripts`, and npm 11
// does not run a git dependency's `prepare` by default). npm then packs the committed tree as it is. This test does the
// same offline: it copies the files git would commit (tracked and untracked, minus .gitignore), packs them with scripts
// off, installs the tarball into a fresh consumer with scripts off, and imports the public entry points from node.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NAME = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).name;
const SPECS = ['', '/mod', '/adapters/switchboard', '/overlays/message-traffic'].map(s => NAME + s);
const hasGit = fs.existsSync(path.join(ROOT, '.git')) && spawnSync('git', ['--version']).status === 0;
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(cmd, args, cwd) {
  // npm_config_* from an outer `npm test` (like ignore-scripts=false or a workspace) must not leak into these runs.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^npm_/i.test(k)));
  const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', timeout: 120_000 });
  assert.equal(r.status, 0, `${cmd} ${args.join(' ')} failed in ${cwd}:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

test('the package installed from its committed files with --ignore-scripts imports from node', { skip: !hasGit && 'not a git checkout' }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'village-packed-'));
  try {
    const src = path.join(tmp, 'src'), consumer = path.join(tmp, 'consumer');
    const files = run('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], ROOT).split('\0').filter(Boolean);
    for (const f of files) {
      const from = path.join(ROOT, f);
      if (!fs.existsSync(from)) continue; // deleted in the working tree
      fs.mkdirSync(path.dirname(path.join(src, f)), { recursive: true });
      fs.copyFileSync(from, path.join(src, f));
    }
    const tarball = run(NPM, ['pack', '--ignore-scripts', '--silent', '--pack-destination', tmp], src).trim().split('\n').pop();
    fs.mkdirSync(consumer);
    fs.writeFileSync(path.join(consumer, 'package.json'), JSON.stringify({ name: 'consumer', private: true, type: 'module' }));
    run(NPM, ['install', '--ignore-scripts', '--offline', '--no-audit', '--no-fund', '--silent', path.join(tmp, tarball)], consumer);
    const probe = `for (const s of ${JSON.stringify(SPECS)}) { const m = await import(s); if (!Object.keys(m).length) throw new Error(s + ' exports nothing'); }
console.log('ok');`;
    assert.equal(run(process.execPath, ['--input-type=module', '-e', probe], consumer).trim(), 'ok');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
