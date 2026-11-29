#!/usr/bin/env node
import { build } from './build.mjs';
import { parseArgs } from 'node:util';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const help = `BuildTrial — compare Webpack builds
Usage: buildtrial --config webpack.config.cjs --target es2020 [--runs 3] [--verify check-build.mjs] [--json]
       buildtrial build [--config webpack.config.cjs] --target es2020 [--strategy auto|baseline|loader|minifier|both] [--verify check-build.mjs]
--target   esbuild output target matching your existing browser or Node target
--verify   Node script run for each trial with BUILDTRIAL_OUTPUT set to its output directory
--runs     Repetitions per strategy, from 1 through 20
--json     Print a machine-readable report`;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function main() {
  const options = { config: { type: 'string' }, target: { type: 'string' }, verify: { type: 'string' },
    runs: { type: 'string', default: '3' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } };
  const args = process.argv.slice(2);
  const production = args[0] === 'build';
  if (production) {
    args.shift();
    delete options.runs;
    options.strategy = { type: 'string' };
  }
  const { values } = parseArgs({ args, options });
  if (values.help) { console.log(help); return; }
  if (production) {
    if (!values.target) throw Error(help);
    return build(values);
  }
  const runs = Number(values.runs);
  if (!values.config || !values.target || !Number.isInteger(runs) || runs < 1 || runs > 20) throw Error(help);
  const strategies = ['baseline', 'loader', 'minifier', 'both'];
  const samples = Object.fromEntries(strategies.map(name => [name, []]));
  const root = mkdtempSync(path.join(process.cwd(), '.buildtrial-'));
  try {
    for (let i = 0; i < runs; i++) {
      // Rotate order to reduce systematic bias from machine warm-up.
      const order = [...strategies.slice(i % 4), ...strategies.slice(0, i % 4)];
      for (const name of order) {
        if (samples[name].some(result => result.error || result.skipped)) continue;
        const report = path.join(root, name + '-' + i + '.json');
        const child = spawnSync(process.execPath, [fileURLToPath(new URL('./trial.mjs', import.meta.url)),
          report, name, values.config, values.target, values.verify || ''], { stdio: ['ignore', 2, 2] });
        if (child.status !== 0) throw Error(child.error?.message || 'Trial worker interrupted: ' + name);
        samples[name].push(JSON.parse(readFileSync(report, 'utf8')));
      }
    }
    const results = strategies.map(strategy => {
      const trials = samples[strategy];
      const failed = trials.find(r => r.error || r.skipped);
      if (failed) return { strategy, ...failed };
      const summary = { strategy, samples: trials.length, checks: trials[0].checks, notes: trials[0].notes };
      for (const key of ['coldMs', 'warmMs', 'entryGzipBytes']) summary[key] = Math.round(median(trials.map(r => r[key])));
      return summary;
    });
    if (values.json) console.log(JSON.stringify(results, null, 2));
    else {
      console.table(results.map(({notes, checks, ...row}) => ({...row, verification: checks?.join(', ')})));
      for (const note of new Set(results.flatMap(row => row.notes || []))) console.log('• ' + note);
    }
    if (results.some(r => r.error)) process.exitCode = 1;
  } finally { rmSync(root, { recursive: true, force: true }); }
}
try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
