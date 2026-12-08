const { spawnSync } = require('node:child_process');
const result = spawnSync('dotnet', ['run', '--project', 'tests/CodeGenerator.Generation.Tests', '--', '.', '--workspace'], { stdio: 'inherit' });
if (result.error) { console.error('Native .NET 8 SDK required:', result.error.message); process.exit(1); }
process.exit(result.status ?? 1);
