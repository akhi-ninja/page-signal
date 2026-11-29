import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

for (const example of ['react-app', 'typescript-sdk']) {
  test(example, () => {
    const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
    const child = spawnSync(process.execPath, [cli, '--config', 'webpack.config.cjs', '--target', 'es2020',
      '--verify', 'verify.cjs', '--runs', '1', '--json'], {
      cwd: new URL('../examples/' + example + '/', import.meta.url), encoding: 'utf8'
    });
    const results = JSON.parse(child.stdout);
    assert.equal(child.status, example === 'react-app' ? 0 : 1, JSON.stringify(results));
    assert.equal(results.length, 4);
    for (const row of results) {
      if (example === 'typescript-sdk' && ['loader', 'both'].includes(row.strategy)) {
        assert.match(row.error, /Missing types artifact/);
      } else {
        assert.ok(row.checks?.includes('verification script passed'), JSON.stringify(row));
        assert.ok(row.entryGzipBytes > 0 && row.coldMs > 0 && row.warmMs > 0);
      }
    }
  });
}
