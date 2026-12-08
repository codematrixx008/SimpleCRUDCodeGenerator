// Execute the existing BS React hook against real React/DOM tooling in a disposable target.
// No framework files or generation paths are replaced. Pass the built target client directory.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const client = process.argv[2] && path.resolve(process.argv[2]);
if (!client || !fs.existsSync(path.join(client, 'package.json'))) {
  throw new Error(
    'Pass a disposable HRMS target client directory with its NPM dependencies restored.',
  );
}
const targetRequire = createRequire(path.join(client, 'package.json'));
const esbuild = targetRequire('esbuild');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'gmg-bs-session-'));
try {
  const output = path.join(temporary, 'session.cjs');
  esbuild.buildSync({
    entryPoints: [path.resolve(__dirname, '../tests/fixtures/gmg-phase2/bs-session.runtime.tsx')],
    outfile: output,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    nodePaths: [path.join(client, 'node_modules')],
    alias: {
      'bs-session-under-test': path.join(
        client,
        'packages/my-bs-controls/src/page-framework/entity/useBsEntityFormSession.ts',
      ),
    },
    external: ['react', 'react-dom/client', 'jsdom'],
  });
  const result = spawnSync(process.execPath, [output], {
    env: { ...process.env, NODE_PATH: path.join(client, 'node_modules') },
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
