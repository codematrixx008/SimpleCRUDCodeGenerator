import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const worker = path.join(root, 'scripts', 'format-generated-source.mjs');
function invoke(files) {
  return spawnSync(process.execPath, [worker], {
    input: JSON.stringify(files), encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 180000,
  });
}
function format(files) {
  const result = invoke(files);
  assert.equal(result.status, 0, result.stderr || String(result.error));
  return JSON.parse(result.stdout);
}
const files = [
  { path: 'nested.tsx', source: 'export const F=()=> (<Outer title={"test"} enabled={true}><Inner fieldName="name" sectionId={3}/></Outer>);\n' },
  { path: 'schema.ts', source: 'export const schema=[{"ColumnName":"name","ColumnId":83701,"IsRequired":true,"LabelKey":"literal  spacing"}];\n' },
  { path: 'hook.ts', source: 'export const merge=(record:Record<string,unknown>,values:Record<string,unknown>)=>({...record,...(values.name!==undefined?{name:values.name}:{}),...(values.code!==undefined?{code:values.code}:{})});' },
];
// Optional owner-supplied, extracted source sample. Never write it.
function collect(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(file);
    else if (entry.isFile() && /\.tsx?$/.test(file)) files.push({ path: file, source: readFileSync(file, 'utf8') });
  }
}
if (process.argv[2]) collect(path.resolve(process.argv[2]));
const result = format(files);
assert.equal(result.length, files.length);
assert.match(result[0], /\n\s+<Inner\b/);
assert.match(result[0], /\n\s+fieldName="name"/);
assert.match(result[1], /ColumnId: 83701/);
assert.match(result[1], /literal  spacing/);
assert(result.every(source => source.endsWith('\n') && !source.includes('\r\n')));
assert.deepEqual(format(files.map((file, i) => ({ ...file, source: result[i] }))), result, 'formatting is idempotent');
const bad = invoke([{ path: 'bad.tsx', source: 'const broken = <Open>;' }]);
assert.notEqual(bad.status, 0);
assert.match(bad.stderr, /bad\.tsx/);
assert.equal(bad.stdout, '');
console.log(`PASS ${files.length} TS/TSX formatting, syntax rejection, deterministic output and fixture value checks`);
