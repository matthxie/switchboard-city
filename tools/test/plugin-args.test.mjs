// tools/plugins/args.mjs: options from the command line, and from npm when `--` is left out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs } from '../plugins/args.mjs';

const spec = { values: ['extends'], flags: ['skin-only'], positionals: 2 };

test('values, flags and positionals; unknown or empty options fail with the usage', () => {
  assert.deepEqual(parseArgs(['world', 'a.b', '--extends', 'x.y', '--skin-only'], spec, 'U', {}), { opts: { extends: 'x.y', 'skin-only': true }, positional: ['world', 'a.b'] });
  assert.throws(() => parseArgs(['--nope'], spec, 'U', {}), /unknown option --nope\nU/);
  assert.throws(() => parseArgs(['--extends'], spec, 'U', {}), /--extends needs a value/);
  assert.throws(() => parseArgs(['--extends', '--skin-only'], spec, 'U', {}), /--extends needs a value/);
});

test('without `--`, npm hands the options over as npm_config_*: a bare --extends leaves its value as a loose word', () => {
  const env = { npm_lifecycle_event: 'new', npm_config_extends: 'true', npm_config_skin_only: 'true' };
  assert.deepEqual(parseArgs(['world', 'a.b', 'agentville.fantasy'], spec, 'U', env), { opts: { 'skin-only': true, extends: 'agentville.fantasy' }, positional: ['world', 'a.b'] });
  assert.deepEqual(parseArgs(['world', 'a.b'], spec, 'U', { npm_lifecycle_event: 'new', npm_config_extends: 'x.y' }).opts, { extends: 'x.y' });
  assert.deepEqual(parseArgs(['world', 'a.b'], spec, 'U', { npm_config_extends: 'x.y' }).opts, {}, 'only under npm');
});
