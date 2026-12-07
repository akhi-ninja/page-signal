import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const pkg = fileURLToPath(new URL('../', import.meta.url));
function example(t, name) {
  const cwd = mkdtempSync(path.join(pkg, '.buildtrial-project-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  cpSync(path.join(pkg, 'examples', name), cwd, { recursive: true });
  return cwd;
}
function run(cwd, ...extra) {
  return spawnSync(process.execPath, [path.join(pkg, 'cli.mjs'), 'build', '--config', 'webpack.config.cjs',
    '--target', 'es2020', '--verify', 'verify.cjs', '--json', ...extra], {cwd, encoding:'utf8'});
}

test('auto installs the smallest eligible build, including lazy chunks and auxiliary files', t => {
  const cwd = example(t, 'react-app');
  writeFileSync(path.join(cwd, 'extra.js'), 'export default 42;');
  const config = path.join(cwd, 'webpack.config.cjs');
  writeFileSync(config, readFileSync(config, 'utf8') + "\nmodule.exports.target = 'node'; module.exports.output.chunkFilename = '[id].lazy.cjs';");
  const entry = path.join(cwd, 'entry.jsx');
  writeFileSync(entry, readFileSync(entry, 'utf8') + '\nexport const load = () => import("./extra.js");');
  mkdirSync(path.join(cwd, 'dist'), { recursive: true });
  writeFileSync(path.join(cwd, 'dist/stale.txt'), 'previous');
  const result = run(cwd);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  const sizes = report.results.map(row => row.assetGzipBytes);
  assert.equal(report.results.find(row => row.strategy === report.selected).assetGzipBytes, Math.min(...sizes));
  const files = readdirSync(path.join(cwd, 'dist'));
  assert.ok(files.includes('app.cjs'));
  assert.ok(!files.includes('stale.txt'));
  assert.ok(files.some(name => /^\d+\.lazy\.cjs$/.test(name)), files.join(', '));
  assert.ok(!readdirSync(cwd).some(name => name.startsWith('.buildtrial-')));
});

test('SDK keeps declarations and a failed explicit strategy preserves the previous dist', t => {
  const cwd = example(t, 'typescript-sdk');
  const chosen = run(cwd);
  assert.equal(chosen.status, 0, chosen.stderr);
  assert.match(JSON.parse(chosen.stdout).selected, /^(baseline|minifier)$/);
  const types = path.join(cwd, 'dist/index.d.ts');
  const before = readFileSync(types, 'utf8');
  const failed = run(cwd, '--strategy', 'loader');
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /Missing types artifact/);
  assert.equal(readFileSync(types,'utf8'), before);
  assert.ok(existsSync(path.join(cwd,'dist/index.cjs')));
});
