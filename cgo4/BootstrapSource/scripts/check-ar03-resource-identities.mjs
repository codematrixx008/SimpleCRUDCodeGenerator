// Read-only development audit; never loads a React runtime layout replica.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../client/', import.meta.url));
const result = spawnSync(process.execPath, ['--test', 'tests/ar03-resource-identities.contract.test.cjs'], { cwd: root, stdio: 'inherit' });
process.exitCode = result.status ?? 1;
