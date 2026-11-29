const byId = id => document.getElementById(id);
const packagePattern = /^((?:@[a-z0-9._~-]+\/)?[a-z0-9][a-z0-9._~-]*)(?:@([^/\s]+))?$/i;
const registry = 'https://registry.npmjs.org/';
const cdn = 'https://data.jsdelivr.com/v1/package/';
const limit = 100;

async function json(url) {
  const response = await fetch(url, {signal: AbortSignal.timeout(15000)});
  if (response.status === 404) throw new Error('Package or version was not found.');
  if (!response.ok) throw new Error('The package data service is unavailable. Try again.');
  return response.json();
}

function manifest(name, version) {
  return json(registry + encodeURIComponent(name) + '/' + encodeURIComponent(version));
}

function filesFor(pkg) {
  return json(cdn + 'npm/' + pkg.name + '@' + encodeURIComponent(pkg.version) + '/flat').then(data => data.files);
}

function bytes(value) {
  if (!Number.isFinite(value)) return 'Unavailable';
  if (value < 1024) return value + ' B';
  if (value < 1024 ** 2) return (value / 1024).toFixed(1) + ' KiB';
  return (value / 1024 ** 2).toFixed(2) + ' MiB';
}

function table(id, label, rows, empty) {
  const box = byId(id);
  if (!rows.length) { box.textContent = empty; return; }
  const grid = document.createElement('table');
  const heading = grid.createTHead().insertRow();
  for (const text of [label, 'Unpacked size']) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = text;
    heading.append(cell);
  }
  const body = grid.createTBody();
  for (const [name, size] of rows.sort((a,b) => (b[1] ?? -1) - (a[1] ?? -1))) {
    const row = body.insertRow();
    row.insertCell().textContent = name;
    row.insertCell().textContent = bytes(size);
  }
  box.replaceChildren(grid);
}

async function dependencies(root, rootSize) {
  const queue = [];
  const requested = new Set();
  const seen = new Set([root.name + '@' + root.version]);
  const rows = [];
  let total = rootSize ?? 0;
  let partial = rootSize == null;
  function enqueue(pkg) {
    const bundled = pkg.bundleDependencies ?? pkg.bundledDependencies ?? [];
    for (const [name, range] of Object.entries(pkg.dependencies ?? {})) {
      if (name in (pkg.optionalDependencies ?? {}) || bundled === true || (Array.isArray(bundled) && bundled.includes(name))) continue;
      const spec = name + '@' + range;
      if (requested.has(spec)) continue;
      if (requested.size >= limit) { partial = true; continue; }
      requested.add(spec);
      queue.push({name, range, spec});
    }
  }
  enqueue(root);
  while (queue.length) {
    const batch = queue.splice(0, 6);
    await Promise.all(batch.map(async ({name, range, spec}) => {
      try {
        if (!packagePattern.test(name) || /[:/]/.test(range)) throw new Error('Unsupported dependency');
        const resolved = await json(cdn + 'resolve/npm/' + name + '@' + encodeURIComponent(range));
        if (!resolved.version) throw new Error('Unresolved range');
        const key = name + '@' + resolved.version;
        if (seen.has(key)) return;
        seen.add(key);
        const pkg = await manifest(name, resolved.version);
        enqueue(pkg);
        let size = pkg.dist?.unpackedSize;
        if (size == null) size = (await filesFor(pkg)).reduce((sum, file) => sum + file.size, 0);
        rows.push([key, size]);
        total += size;
      } catch {
        rows.push([spec, null]);
        partial = true;
      }
    }));
  }
  return {rows, total, partial};
}

async function analyze(input) {
  byId('pkg').value = input;
  const parsed = input.match(packagePattern);
  if (!parsed || input.length > 280) throw new Error('Enter an npm package name, optionally followed by an exact version or tag.');
  byId('status').textContent = 'Looking up package…';
  const pkg = await manifest(parsed[1], parsed[2] || 'latest');
  byId('title').textContent = pkg.name + '@' + pkg.version;
  byId('description').textContent = pkg.description || '';
  byId('report').hidden = false;
  byId('size').textContent = bytes(pkg.dist?.unpackedSize);
  byId('count').textContent = pkg.dist?.fileCount ?? 'Loading…';
  byId('total').textContent = 'Calculating…';
  byId('status').textContent = 'Checking published files and dependencies…';
  const fileTask = filesFor(pkg).then(files => {
    byId('count').textContent = files.length;
    table('files', 'File', files.map(file => [file.name, file.size]), 'No published files.');
    return files.reduce((sum, file) => sum + file.size, 0);
  }).catch(() => {
    byId('files').textContent = 'The file listing is unavailable.';
    byId('count').textContent = pkg.dist?.fileCount ?? 'Unavailable';
    return null;
  });
  const rootSize = pkg.dist?.unpackedSize ?? await fileTask;
  byId('size').textContent = bytes(rootSize);
  const {rows, total, partial} = await dependencies(pkg, rootSize);
  byId('total').textContent = (partial ? '≥ ' : '') + bytes(total);
  byId('coverage').textContent = (partial ? 'Partial estimate. ' : '') +
    'Counts each resolved package version once. Excludes optional, peer and development dependencies. Checks up to 100 dependency requests.';
  table('dependencies', 'Package or requested range', rows, 'No additional required runtime dependencies.');
  await fileTask;
  byId('status').textContent = partial ? 'Analysis completed with partial dependency coverage.' : 'Analysis complete.';
}

const query = new URLSearchParams(location.search).get('pkg');
if (query) analyze(query.trim()).catch(error => {
  byId('status').textContent = error.name === 'TimeoutError' ? 'The lookup timed out. Try again.' : error.message;
});
