// Builds the app for production and writes a bundle size report.
//
// Usage: node scripts/bundle-report.mjs <out-dir>
//
// Writes <out-dir>/report.md, copies the esbuild metafile to
// <out-dir>/browser-stats.json and, if `npx esbuild-visualizer` works,
// <out-dir>/treemap.html. Run it the same way before and after a change and
// compare the two report.md files.

import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const JSON_SOURCE_DIR = 'src/assets/json/';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const wwwDir = join(root, 'www');
const browserDir = join(wwwDir, 'browser');
const statsFile = join(wwwDir, 'browser-stats.json');

function main() {
  const outArg = process.argv[2];
  if (!outArg) {
    console.error('Usage: node scripts/bundle-report.mjs <out-dir>');
    process.exit(1);
  }
  const outDir = resolve(process.cwd(), outArg);

  build();
  if (!existsSync(statsFile)) {
    throw new Error(`Build finished but ${statsFile} is missing`);
  }

  mkdirSync(outDir, { recursive: true });
  const metafile = JSON.parse(readFileSync(statsFile, 'utf8'));
  const report = renderReport(metafile);
  writeFileSync(join(outDir, 'report.md'), report);
  const statsCopy = join(outDir, 'browser-stats.json');
  copyFileSync(statsFile, statsCopy);
  makeTreemap(statsCopy, join(outDir, 'treemap.html'));

  console.log(`\nWrote ${relative(process.cwd(), join(outDir, 'report.md'))}`);
}

function build() {
  console.log('Running ng build --configuration production --stats-json ...');
  const result = spawnSync('npx', ['ng', 'build', '--configuration', 'production', '--stats-json'], {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    throw new Error(`ng build failed with exit code ${result.status}`);
  }
}

/** Splits the emitted JS and CSS files into initial, worker and lazy. */
function classifyOutputs(outputs) {
  const emitted = (file) => existsSync(join(browserDir, file));
  const missingJs = Object.keys(outputs).filter((f) => f.endsWith('.js') && !emitted(f));
  if (missingJs.length > 0) {
    throw new Error(`Chunks in the metafile but not in www/browser: ${missingJs.join(', ')}`);
  }
  // Component styles appear as .css outputs but are inlined into JS, so only count CSS that was written.
  const files = Object.keys(outputs).filter((f) => f.endsWith('.js') || (f.endsWith('.css') && emitted(f)));

  // Everything reachable from an entry through static imports loads with it.
  const reachableViaStaticImports = (entries) => {
    const seen = new Set();
    const stack = [...entries];
    while (stack.length > 0) {
      const file = stack.pop();
      if (seen.has(file) || !outputs[file]) continue;
      seen.add(file);
      for (const imp of outputs[file].imports ?? []) {
        if (imp.kind === 'import-statement' && !imp.external) stack.push(imp.path);
      }
    }
    return seen;
  };

  const entryPoint = (file) => outputs[file].entryPoint ?? '';
  const initial = reachableViaStaticImports(
    files.filter((f) => entryPoint(f) === 'src/main.ts' || entryPoint(f).startsWith('angular:styles/global'))
  );
  const worker = reachableViaStaticImports(files.filter((f) => /\.worker\.ts$/.test(entryPoint(f))));

  const kindOf = new Map();
  for (const file of files) {
    // A chunk shared by the worker and the app counts as initial: that is where users pay for it first.
    kindOf.set(file, initial.has(file) ? 'initial' : worker.has(file) ? 'worker' : 'lazy');
  }
  return kindOf;
}

function sizesOf(path) {
  const content = readFileSync(path);
  return { raw: content.length, gzip: gzipSync(content, { level: 9 }).length };
}

function renderReport(metafile) {
  const { outputs } = metafile;
  const kindOf = classifyOutputs(outputs);
  const sizes = new Map([...kindOf.keys()].map((file) => [file, sizesOf(join(browserDir, file))]));

  const totals = {
    initial: { raw: 0, gzip: 0, count: 0 },
    worker: { raw: 0, gzip: 0, count: 0 },
    lazy: { raw: 0, gzip: 0, count: 0 },
  };
  for (const [file, kind] of kindOf) {
    totals[kind].raw += sizes.get(file).raw;
    totals[kind].gzip += sizes.get(file).gzip;
    totals[kind].count += 1;
  }

  const lines = [];
  lines.push('# Bundle size report', '');
  lines.push(`- Built: ${new Date().toISOString()}`);
  lines.push(
    `- Branch: \`${git('branch', '--show-current')}\`, commit \`${git('rev-parse', '--short', 'HEAD')}\`${git('status', '--porcelain', '--', '.', ':!scripts') ? ' (uncommitted changes)' : ''}`
  );
  lines.push('- Command: `ng build --configuration production --stats-json`');
  lines.push(
    '- Sizes are the emitted files in `www/browser/`. Gzip is level 9, close to what users download. 1 KB = 1024 bytes.',
    '- Initial is what `index.html` loads (main, its static imports, global styles). A chunk shared by the app and the worker counts as initial, so the worker group is only what the worker alone pulls in.',
    ''
  );

  lines.push('## Totals', '');
  lines.push('| Group | Files | Raw | Gzip |', '| --- | ---: | ---: | ---: |');
  for (const kind of ['initial', 'worker', 'lazy']) {
    const t = totals[kind];
    lines.push(`| ${kind} | ${t.count} | ${kb(t.raw)} | ${kb(t.gzip)} |`);
  }
  lines.push('');

  lines.push(`## Chunks that contain \`${JSON_SOURCE_DIR}\` files`, '');
  lines.push('`bytesInOutput` is what the file adds to the minified chunk, before gzip.', '');
  lines.push(
    '| Chunk | Group | Chunk raw | Chunk gzip | JSON file | bytesInOutput |',
    '| --- | --- | ---: | ---: | --- | ---: |'
  );
  const jsonChunks = [...kindOf.keys()]
    .map((file) => ({
      file,
      json: Object.entries(outputs[file].inputs ?? {})
        .filter(([input]) => input.startsWith(JSON_SOURCE_DIR))
        .map(([input, info]) => ({ input, bytes: info.bytesInOutput }))
        .sort((a, b) => b.bytes - a.bytes),
    }))
    .filter((c) => c.json.length > 0)
    .sort((a, b) => a.file.localeCompare(b.file));
  if (jsonChunks.length === 0) {
    lines.push('| (none) | | | | | |');
  }
  for (const { file, json } of jsonChunks) {
    json.forEach(({ input, bytes }, i) => {
      const chunkCells =
        i === 0
          ? `\`${file}\` | ${kindOf.get(file)} | ${kb(sizes.get(file).raw)} | ${kb(sizes.get(file).gzip)}`
          : ' | | |';
      lines.push(`| ${chunkCells} | \`${input.slice(JSON_SOURCE_DIR.length)}\` | ${kb(bytes)} |`);
    });
  }
  lines.push('');

  lines.push('## Runtime assets in `www/browser/assets/json/`', '');
  lines.push('Copied from `src/assets/` as separate files, not bundled into any chunk.', '');
  lines.push('| File | Raw | Gzip |', '| --- | ---: | ---: |');
  const assetDir = join(browserDir, 'assets', 'json');
  const assets = existsSync(assetDir) ? listFiles(assetDir) : [];
  if (assets.length === 0) {
    lines.push('| (none) | | |');
  }
  for (const path of assets.sort((a, b) => statSync(b).size - statSync(a).size || a.localeCompare(b))) {
    const { raw, gzip } = sizesOf(path);
    lines.push(`| \`${relative(assetDir, path)}\` | ${kb(raw)} | ${kb(gzip)} |`);
  }
  lines.push('');

  return lines.join('\n');
}

function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

function makeTreemap(stats, out) {
  console.log('Making treemap with npx esbuild-visualizer ...');
  rmSync(out, { force: true });
  const result = spawnSync(
    'npx',
    ['--yes', 'esbuild-visualizer', '--metadata', stats, '--filename', out, '--template', 'treemap'],
    { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' }
  );
  if (result.status !== 0 || !existsSync(out)) {
    console.warn('Treemap skipped: esbuild-visualizer failed. The report is still complete.');
  }
}

function git(...args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : '?';
}

function kb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

main();
