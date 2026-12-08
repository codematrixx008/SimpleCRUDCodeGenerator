const assert=require('node:assert/strict'),fs=require('node:fs');
const s=fs.readFileSync('Server/Compatibility/Generation/Services/ProjectGenerationService.cs','utf8');
assert.match(s,/var requestOverrides = workspaceOverrides\?\.Copy\(\)/);
assert.match(s,/var overrides = requestOverrides \?\? planner\.ReadOverrides\(\)/);
assert.match(s,/var inventory = planner\.Build\(\[\], "selection", overrides\)/);
for(const name of ['plan','final']) assert.match(s,new RegExp(`var ${name} = planner\\.Build\\(prepared, GenerationPlanner\\.Fingerprint\\(snapshots\\.OrderBy\\(s => s\\.Key\\)\\.ToArray\\(\\)\\), overrides\\)`));
assert.match(s,/final\.Fingerprint != plan\.Fingerprint/);
console.log('PASS: source continuity guard; all three planning calls use the same request-local overrides. Not native execution.');
