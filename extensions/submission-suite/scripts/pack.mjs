import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import manifest from '../package.json' with { type: 'json' };

const dest = resolve('artifacts');
await mkdir(dest, { recursive: true });
const npm = (...args) => execFileSync(process.execPath, [process.env.npm_execpath, ...args], { encoding: 'utf8' });
const packed = JSON.parse(npm('pack', '--json', '--workspaces', '--ignore-scripts', '--pack-destination', dest));
assert.equal(packed.length, 10);
for (const pkg of packed) {
  const paths = pkg.files.map(file => file.path);
  assert.ok(paths.includes('LICENSE') && paths.includes('README.md') && paths.some(p => p.endsWith('.d.ts')), pkg.name);
  assert.ok(!paths.some(p => /(^|\/)(node_modules|test|fixtures|web)\//.test(p)), pkg.name);
}

// Install outside this repository. An accidental workspace link or relative
// import back into the portal must fail the same way it would for a consumer.
const cwd = await mkdtemp(join(tmpdir(), 'pagesignal-consumer-'));
const run = (...args) => execFileSync(process.execPath, args, { cwd, stdio: 'inherit' });
try {
  const { '@angular/compiler-cli': compiler, ...peers } = manifest.devDependencies;
  await writeFile(join(cwd, 'package.json'), JSON.stringify({ private: true, type: 'module', devDependencies: peers }));
  run(process.env.npm_execpath, 'install', '--ignore-scripts', '--prefer-offline', '--no-fund', '--no-audit',
    ...packed.map(pkg => join(dest, pkg.filename)));
  await cp('test', join(cwd, 'test'), { recursive: true });
  await cp('tsconfig.json', join(cwd, 'tsconfig.json'));
  run('node_modules/typescript/bin/tsc', '--noEmit');
  run('--test', '--test-concurrency=2', 'test/components.test.mjs', 'test/langgraph.test.mjs',
    'test/formats.test.mjs', 'test/client.test.mjs');
  console.log('Verified all ' + packed.length + ' packed SDKs and integrations in a clean application.');
} finally {
  await rm(cwd, { recursive: true, force: true });
}
