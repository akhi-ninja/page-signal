import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Volume, createFsFromVolume } from 'memfs';
import { gzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';

const [report, strategy, configFile, target, verify, command] = process.argv.slice(2);
const project = createRequire(path.resolve('package.json'));
const notes = new Set();

function rewriteRules(rules, replacement, counter) {
  return rules.map(rule => {
    if (!rule || typeof rule !== 'object') return rule;
    const next = { ...rule };
    for (const key of ['oneOf', 'rules']) {
      if (Array.isArray(next[key])) next[key] = rewriteRules(next[key], replacement, counter);
    }
    function transform(item) {
      const id = typeof item === 'string' ? item : item?.loader;
      if (!id || !/(^|[/\\])(babel-loader|ts-loader)(?:[/\\]|$)/.test(id)) return item;
      counter.count++;
      notes.add('Replacing Babel or TypeScript transforms can change behavior. Verify custom plugins, decorator metadata and type checking.');
      return { loader: replacement, options: { target } };
    }
    if (next.loader) {
      const original = { loader: next.loader, options: next.options };
      const changed = transform(original);
      if (changed !== original) Object.assign(next, changed);
    } else if (next.use) next.use = Array.isArray(next.use) ? next.use.map(transform) : transform(next.use);
    return next;
  });
}

async function trial() {
  const webpack = project('webpack');
  const manifest = project('./package.json');
  const output = report + '.out';
  const imported = (await import(pathToFileURL(path.resolve(configFile)))).default;
  const base = await (typeof imported === 'function' ? imported({ WEBPACK_BUILD: true, WEBPACK_BUNDLE: true }, { mode: 'production' }) : imported);
  if (!base || Array.isArray(base)) throw Error('Provide one Webpack configuration per trial.');
  const tsConfig = path.resolve('tsconfig.json');
  if (existsSync(tsConfig)) {
    let ts;
    try { ts = project('typescript'); } catch { notes.add('Install TypeScript to inspect tsconfig settings.'); }
    if (ts) {
      const parsed = ts.getParsedCommandLineOfConfigFile(tsConfig, {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic() {} });
      if (parsed?.options.emitDecoratorMetadata) notes.add('emitDecoratorMetadata requires a separate compatible transform.');
      if (parsed?.options.declaration) notes.add('Declaration output is enabled. Preserve the declaration-emitting step.');
      if (parsed?.options.paths) notes.add('Check that Webpack resolves the aliases defined in tsconfig.');
    }
  }
  const config = { ...base, mode: base.mode || 'production', cache: { type: 'memory' },
    output: { ...base.output, ...(command === 'build' && { path: path.resolve('dist') }), clean: false } };
  if (config.mode !== 'production') throw Error('Use a production configuration for comparable minifier trials.');
  if (strategy === 'loader' || strategy === 'both') {
    const counter = { count: 0 };
    config.module = { ...base.module, rules: rewriteRules(base.module?.rules || [], project.resolve('esbuild-loader'), counter) };
    if (!counter.count) return { skipped: 'No static Babel or ts-loader rule found.' };
  }
  if (strategy === 'minifier' || strategy === 'both') {
    if (base.optimization?.minimize === false) return { skipped: 'Baseline minification disabled.' };
    if (base.optimization?.minimizer) return { skipped: 'Custom minimizer chain requires manual comparison.' };
    const { EsbuildPlugin } = project('esbuild-loader');
    config.optimization = { ...base.optimization, minimizer: [new EsbuildPlugin({ target, format: undefined })] };
  }
  const compiler = webpack(config);
  const memory = createFsFromVolume(new Volume());
  compiler.outputFileSystem = memory;
  const dist = compiler.outputPath;
  async function run() {
    const start = performance.now();
    const stats = await new Promise((resolve, reject) => compiler.run((err, result) => err ? reject(err) : resolve(result)));
    const ms = performance.now() - start;
    if (stats.hasErrors()) throw Error(stats.toString({ all: false, errors: true }).slice(0, 2500));
    return { ms, stats };
  }
  let cold, warm;
  try { cold = await run(); warm = command === 'build' ? cold : await run(); }
  finally { await new Promise((resolve, reject) => compiler.close(error => error ? reject(error) : resolve())); }
  // A warm compilation may reuse declarations emitted only by the cold build.
  function copyOutput(directory) {
    for (const entry of memory.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, String(entry.name));
      if (entry.isDirectory()) { copyOutput(file); continue; }
      if (!entry.isFile()) continue;
      const destination = path.join(output, path.relative(dist, file));
      mkdirSync(path.dirname(destination), {recursive: true});
      writeFileSync(destination, memory.readFileSync(file));
    }
  }
  copyOutput(dist);
  const assets = new Set();
  for (const entry of warm.stats.compilation.entrypoints.values()) {
    for (const name of entry.getFiles()) if (/\.(?:[cm]?js|css)$/.test(name)) assets.add(name);
  }
  let entryGzipBytes = 0;
  for (const name of assets) entryGzipBytes += gzipSync(readFileSync(path.join(output, name))).length;
  const checks = [];
  for (const [field, declared] of Object.entries({ main: manifest.main, module: manifest.module, types: manifest.types || manifest.typings })) {
    if (typeof declared !== 'string') continue;
    const rel = path.relative(dist, path.resolve(declared));
    if (rel.startsWith('..' + path.sep) || rel === '..' || path.isAbsolute(rel)) {
      notes.add(field + ' is outside the configured output directory and was not checked.');
    } else if (!existsSync(path.join(output, rel))) throw Error('Missing ' + field + ' artifact: ' + declared);
    else checks.push(field);
  }
  if (verify) {
    const result = spawnSync(process.execPath, [path.resolve(verify)], { stdio: ['ignore', 2, 2],
      env: { ...process.env, BUILDTRIAL_OUTPUT: output, BUILDTRIAL_STRATEGY: strategy } });
    if (result.status !== 0) throw Error('Project verification failed for ' + strategy);
    checks.push('verification script passed');
  } else checks.push('tests and type checks skipped');
  if (command === 'build') {
    let assetGzipBytes = 0;
    for (const { name } of cold.stats.compilation.getAssets()) {
      if (/\.(?:[cm]?js|css)$/i.test(name)) assetGzipBytes += gzipSync(readFileSync(path.join(output, name))).length;
    }
    return { assetGzipBytes, checks, notes: [...notes] };
  }
  return { coldMs: cold.ms, warmMs: warm.ms, entryGzipBytes, checks, notes: [...notes] };
}

try { writeFileSync(report, JSON.stringify(await trial())); }
catch (error) { writeFileSync(report, JSON.stringify({ error: error.message, notes: [...notes] })); }
