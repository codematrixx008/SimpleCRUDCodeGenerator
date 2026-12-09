/**
 * Build the source-free consumer package from Vite ESM output + TypeScript declarations.
 * This function never writes to `src` or edits the developer package manifest.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ownRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const entries = {
  '.': ['index', 'index'],
  './popover': ['popover', 'components/controls/customcomponent/BsAnchoredPopover/index'],
  './enterprise-grid': ['enterprise-grid', 'components/controls/customcomponent/BsEnterpriseDataGrid/index'],
  './actions': ['actions', 'components/controls/customcomponent/BsActionToolbar/index'],
  './navigation/core': ['navigation-core', 'navigation/core/index'],
  './navigation/redux': ['navigation-redux', 'navigation/adapters/redux/index'],
  './navigation': ['navigation', 'navigation/index'],
  './navigation/zustand': ['navigation-zustand', 'navigation/adapters/zustand/index'],
  './navigation/routing': ['navigation-routing', 'navigation/core/routing/index'],
  './forms': ['forms', 'forms/index'],
  './modules': ['modules', 'modules/index'],
  './page-framework': ['page-framework', 'page-framework/index'],
  './grid-contracts': ['grid-contracts', 'grid-contracts/index'],
  './enterprise-grid/contracts': [
    'enterprise-grid-contracts',
    'components/controls/customcomponent/BsEnterpriseDataGrid/core/types',
  ],
};

const isSourceFile = file => /\.(?:ts|tsx|jsx|mts|cts)$/i.test(file) && !/\.d\.(?:ts|mts|cts)$/i.test(file);

export function stageDistribution(root = ownRoot) {
  const dist = path.join(root, 'dist');
  const target = path.join(root, 'dist-package');
  const source = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  if (!fs.existsSync(path.join(dist, 'index.js')) || !fs.existsSync(path.join(dist, 'types/index.d.ts'))) {
    throw new Error('Missing compiled ESM and declarations; run npm run build:distribution after npm ci.');
  }

  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(dist, target, {
    recursive: true,
    filter: file => !/\.map$/i.test(file),
  });

  // Public CSS subpaths retain the original, intentionally narrow Contact styling.
  const cssExports = {};
  for (const [key, value] of Object.entries(source.exports ?? {})) {
    if (!key.endsWith('.css')) continue;
    if (typeof value !== 'string' || !value.startsWith('./src/') || !value.endsWith('.css')) {
      throw new Error(`CSS export must resolve into src/: ${key}`);
    }
    const relative = value.slice('./src/'.length);
    const from = path.join(root, 'src', relative);
    const to = path.join(target, relative);
    if (!fs.existsSync(from)) throw new Error(`Missing source CSS: ${key}`);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
    cssExports[key] = './' + relative.replaceAll(path.sep, '/');
  }

  // CSS assets used by the public @import graphs also need to exist in the package.
  const copyCSS = (folder, prefix = '') => {
    for (const item of fs.readdirSync(folder, { withFileTypes: true })) {
      const rel = prefix ? prefix + '/' + item.name : item.name;
      if (item.isDirectory()) copyCSS(path.join(folder, item.name), rel);
      else if (item.isFile() && item.name.endsWith('.css')) {
        const out = path.join(target, rel);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.copyFileSync(path.join(folder, item.name), out);
      }
    }
  };
  copyCSS(path.join(root, 'src'));

  // Vite library builds extract styles from imported components. Unlike the
  // source mode, compiled JS does not automatically re-import those CSS files.
  // One stable public runtime.css entry imports all CSS assets emitted by Vite.
  const builtCSS = [];
  const visitBuilt = (folder, prefix = '') => {
    for (const item of fs.readdirSync(folder, { withFileTypes: true })) {
      const rel = prefix ? prefix + '/' + item.name : item.name;
      if (item.isDirectory()) visitBuilt(path.join(folder, item.name), rel);
      else if (item.isFile() && rel.endsWith('.css')) builtCSS.push(rel);
    }
  };
  visitBuilt(dist);
  if (!builtCSS.length) throw new Error('Vite emitted no runtime CSS; refusing an unstyled Junior package.');
  builtCSS.sort();
  fs.writeFileSync(path.join(target, 'runtime.css'),
    builtCSS.map(css => `@import "./${css}";`).join('\n') + '\n');
  cssExports['./runtime.css'] = './runtime.css';


  const exports = Object.fromEntries(
    Object.entries(entries).map(([key, [js, dts]]) => [key, {
      types: `./types/${dts}.d.ts`,
      import: `./${js}.js`,
    }]),
  );
  Object.assign(exports, cssExports);
  const pkg = {
    name: source.name,
    version: source.version,
    private: true,
    type: 'module',
    main: './index.js',
    module: './index.js',
    types: './types/index.d.ts',
    exports,
    peerDependencies: source.peerDependencies,
    peerDependenciesMeta: source.peerDependenciesMeta,
    dependencies: source.dependencies,
  };
  fs.writeFileSync(path.join(target, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');

  // Keep the lockfile for the canonical generation-pin tooling; not required at runtime.
  for (const item of ['package-lock.json', 'THIRD_PARTY_NOTICES.txt']) {
    const from = path.join(root, item);
    if (fs.existsSync(from)) fs.copyFileSync(from, path.join(target, item));
  }
  if (fs.existsSync(path.join(root, 'LICENSES'))) {
    fs.cpSync(path.join(root, 'LICENSES'), path.join(target, 'LICENSES'), { recursive: true });
  }

  const check = folder => {
    for (const item of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, item.name);
      const rel = path.relative(target, full).replaceAll(path.sep, '/');
      if (item.isSymbolicLink()) throw new Error(`Distribution must not contain symlinks: ${rel}`);
      if (item.isDirectory()) {
        if (['src', 'node_modules', 'tests', 'scripts'].includes(item.name)) {
          throw new Error(`Source/build directory leaked into distribution: ${rel}`);
        }
        check(full);
      } else if (item.name.endsWith('.map') || isSourceFile(item.name)) {
        throw new Error(`Source or source map leaked into distribution: ${rel}`);
      }
    }
  };
  check(target);
  for (const [key, exportValue] of Object.entries(exports)) {
    const assets = typeof exportValue === 'string' ? [exportValue] : Object.values(exportValue);
    for (const asset of assets) {
      if (!fs.existsSync(path.join(target, asset))) throw new Error(`Missing compiled export ${key} → ${asset}`);
    }
  }
  console.log(`PASS source-free package staged: ${target}`);
  return { directory: target, manifest: pkg };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  stageDistribution();
}
