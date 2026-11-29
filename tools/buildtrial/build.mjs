import path from 'node:path';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, rmdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const strategies = ['baseline', 'loader', 'minifier', 'both'];

function installOutput(source, destination) {
  const lock = path.resolve('.buildtrial-dist.lock');
  mkdirSync(lock);
  const backup = path.join(lock, 'previous');
  let backedUp = false;
  try {
    const existing = lstatSync(destination, { throwIfNoEntry: false });
    if (existing) {
      if (!existing.isDirectory()) throw Error('dist must be a directory.');
      renameSync(destination, backup);
      backedUp = true;
    }
    try {
      renameSync(source, destination);
    } catch (error) {
      if (backedUp) {
        renameSync(backup, destination);
        backedUp = false;
      }
      throw error;
    }
    if (backedUp) {
      rmSync(backup, { recursive: true });
      backedUp = false;
    }
  } finally {
    // Keep the backup available if restoring or deleting it failed.
    if (!backedUp) rmdirSync(lock);
  }
}

export function build(options) {
  if (!options.config) {
    const matches = ['webpack.config.js', 'webpack.config.cjs', 'webpack.config.mjs'].filter(name => existsSync(name));
    if (matches.length !== 1) throw Error('Specify --config with the path to your Webpack production config.');
    options.config = matches[0];
  }
  if (!lstatSync(options.config, { throwIfNoEntry: false })) throw Error('Webpack config not found: ' + path.resolve(options.config));
  const requested = options.strategy || 'auto';
  if (requested !== 'auto' && !strategies.includes(requested)) throw Error('Unknown build strategy: ' + requested);
  const root = mkdtempSync(path.resolve('.buildtrial-'));
  const results = [];
  try {
    for (const strategy of requested === 'auto' ? strategies : [requested]) {
      const report = path.join(root, strategy + '.json');
      const child = spawnSync(process.execPath, [fileURLToPath(new URL('./trial.mjs', import.meta.url)),
        report, strategy, options.config, options.target, options.verify || '', 'build'], {
        env: { ...process.env, NODE_ENV: 'production' }, stdio: ['ignore', 2, 2]
      });
      if (child.status !== 0) throw Error(child.error?.message || 'Build worker interrupted: ' + strategy);
      const result = JSON.parse(readFileSync(report, 'utf8'));
      results.push({ strategy, ...result });
      if (!options.json && (result.error || result.skipped)) console.error(strategy + ': ' + (result.error || result.skipped));
    }
    const eligible = results.filter(row => Number.isFinite(row.assetGzipBytes));
    // Stable sort favors baseline on a tie.
    eligible.sort((a, b) => a.assetGzipBytes - b.assetGzipBytes);
    const winner = eligible[0];
    if (!winner) throw Error('No eligible production build. ' + results.map(r => r.strategy + ': ' + (r.error || r.skipped)).join('\n'));
    installOutput(path.join(root, winner.strategy + '.json.out'), path.resolve('dist'));
    if (options.json) console.log(JSON.stringify({ output: 'dist', selected: winner.strategy, results }, null, 2));
    else console.log('Built dist/ using ' + winner.strategy + ' (' + winner.assetGzipBytes + ' gzip bytes across emitted JS and CSS). ' + winner.checks.join(', '));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
