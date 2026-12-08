const { spawnSync } = require('node:child_process');
const result = spawnSync(process.execPath, ['scripts/test-workspace-browser.cjs'], { stdio: 'inherit', env: { ...process.env, WORKSPACE_HTTP_ONLY: '1' } });
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
