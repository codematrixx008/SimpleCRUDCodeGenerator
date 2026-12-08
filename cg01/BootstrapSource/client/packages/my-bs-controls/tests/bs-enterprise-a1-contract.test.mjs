/**
 * Verifies the Enterprise schema compatibility contracts against the TanStack declarations.
 * every SchemaColumnDef property, and every BsTanDataGridBaseProps property.
 * No grid runtime or packages beyond TypeScript are needed; when installing
 * dependencies, TypeScript is already a development dependency.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let ts;
try {
  ts = require('typescript');
} catch {
  // Supports clean checkout in an environment with global TypeScript only.
  const globalRoot = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim();
  ts = require(join(globalRoot, 'typescript'));
}
const here = dirname(fileURLToPath(import.meta.url));
const base = join(here, '..', 'src', 'components', 'controls', 'customcomponent');
const tanStackTypesPath = join(base, 'BsTanDataGrid', 'types.ts');
const bsBasePath = join(base, 'BsTanDataGrid', 'BsGridCommon.tsx');
const enterpriseTypesPath = join(base, 'BsEnterpriseDataGrid', 'types.ts');
const enterpriseIndexPath = join(base, 'BsEnterpriseDataGrid', 'index.ts');
const enterpriseCorePath = join(base, 'BsEnterpriseDataGrid', 'core', 'types.ts');
const rootIndexPath = join(here, '..', 'src', 'index.ts');
function parse(path) {
  const text = readFileSync(path, 'utf8');
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  assert.deepEqual(file.parseDiagnostics.map(d => d.messageText), [], `Parse errors in ${path}`);
  return file;
}
function declarations(file) {
  const result = new Map();
  for (const node of file.statements) {
    if ((ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) {
      result.set(node.name.text, node);
    }
  }
  return result;
}
function members(node) {
  if (ts.isInterfaceDeclaration(node)) return node.members;
  if (ts.isTypeAliasDeclaration(node) && ts.isTypeLiteralNode(node.type)) return node.type.members;
  return [];
}
function memberKey(node) {
  if (!node.name) return '(anonymous member)';
  return node.name.getText().replace(/^['"]|['"]$/g, '');
}
function compareMembers(original, migrated, label, expectedAdditions = []) {
  const oldMembers = members(original);
  const newMembers = members(migrated);
  const oldNames = new Set(oldMembers.map(memberKey));
  const additions = newMembers.map(memberKey).filter(name => !oldNames.has(name));
  assert.deepEqual(additions, expectedAdditions, `${label}: changed member additions`);
  for (const m of oldMembers) {
    const key = memberKey(m);
    const counterpart = newMembers.find(item => memberKey(item) === key);
    assert.ok(counterpart, `${label}: lost property ${key}`);
    assert.equal(!!counterpart.questionToken, !!m.questionToken, `${label}.${key}: optionality changed`);
    assert.equal(counterpart.kind, m.kind, `${label}.${key}: member syntax changed`);
  }
}

const oldTypes = declarations(parse(tanStackTypesPath));
const oldBase = declarations(parse(bsBasePath));
const newTypes = declarations(parse(enterpriseTypesPath));
const renames = {
  BsTanDataGridMode: 'BsEnterpriseSchemaGridMode',
  BsColumnDef: 'BsEnterpriseSchemaColumnDef',
  BsTanDataGridProps: 'BsEnterpriseSchemaGridProps',
};
for (const [name, def] of oldTypes) {
  const destName = renames[name] ?? name;
  const copied = newTypes.get(destName);
  assert.ok(copied, `Missing source declaration: ${name} -> ${destName}`);
  assert.equal(copied.kind, def.kind, `Changed kind of declaration ${name}`);
  const additions = name === 'SchemaColumnDef'
    ? ['preview', 'gridDataType', 'rendererKey', 'headerAlignment', 'searchable', 'validationRules']
    : [];
  compareMembers(def, copied, name, additions);
}
const originalBase = oldBase.get('BsTanDataGridBaseProps');
assert.ok(originalBase);
const copiedBase = newTypes.get('BsEnterpriseSchemaGridBaseProps');
assert.ok(copiedBase);
compareMembers(originalBase, copiedBase, 'BsTanDataGridBaseProps');
assert.ok(newTypes.has('BsRowKey'), 'BsRowKey alias missing');
const bsModes = newTypes.get('BsEnterpriseSchemaGridMode').type.getText();
for (const value of ['paged', 'infinite']) {
  assert.ok(bsModes.includes(`"${value}"`), `Legacy mode ${value} dropped`);
}
assert.ok(bsModes.includes('BsEnterpriseGridMode'), 'Existing four-mode Enterprise union not referenced');
const core = readFileSync(enterpriseCorePath, 'utf8');
assert.ok(core.includes("'client-pagination' | 'client-infinite' | 'server-pagination' | 'server-infinite'"));
assert.ok(core.includes('selectedRowIds: string[]'));
assert.ok(core.includes('getSelectedRowIds(): string[]'));
const idx = readFileSync(enterpriseIndexPath, 'utf8');
assert.ok(idx.includes("export type * from './types'"), 'Enterprise public entry is missing its schema types');
const rootIdx = readFileSync(rootIndexPath, 'utf8');
assert.ok(rootIdx.includes('SchemaColumnDef,'), 'Existing Bs root public contract lost');
assert.ok(!rootIdx.includes('export * from \'./components/controls/customcomponent/BsEnterpriseDataGrid\''), 'Ambiguous SchemaColumnDef root export');
assert.ok(!existsSync(join(base, 'BsEnterpriseDataGrid', 'schemaMapping.ts')), 'Unexpected external schema mapper');
const tests = [
  `${oldTypes.size} original exported Bs type declarations retained`,
  `${members(oldTypes.get('SchemaColumnDef')).length} SchemaColumnDef members retained`,
  `${members(originalBase).length} BsTanDataGridBaseProps members retained`,
  'Legacy modes plus Enterprise four-mode contract retained',
  'Single selectedRowIds core state and Bs root exports unchanged',
  'Enterprise public schema exports present',
];
for (const line of tests) console.log(`PASS ${line}`);
