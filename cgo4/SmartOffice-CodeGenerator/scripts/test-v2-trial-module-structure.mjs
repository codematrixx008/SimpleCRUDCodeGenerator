// Scope-specific adaptation of the Dec01 reference module structure checker.
// Run only against the disposable separation trial; original full-reference test is unchanged.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(process.argv[2], 'client/src/modules');
const read = (file) => readFileSync(file, 'utf8');
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const file = join(dir, entry.name);
  return entry.isDirectory() ? walk(file) : [file];
});
const embedded = new Set(['documents', 'notes']);
let primaryCount = 0, embeddedCount = 0, tsxCount = 0;
for (const folder of readdirSync(root, { withFileTypes: true }).filter(x => x.isDirectory())) {
  const dir = join(root, folder.name);
  const files = walk(dir);
  for (const file of files.filter(x => x.endsWith('.tsx'))) {
    tsxCount++;
    assert.doesNotMatch(read(file), /<(?:button|input|select|textarea|dialog)\b/, `Native control in ${file}`);
  }
  if (folder.name === 'departments') {
    assert.deepEqual(files, [join(dir, 'popups/DepartmentSearchPopup.tsx')]);
    assert.match(read(files[0]), /GridLookupPopup/);
    console.log('PASS departments: retained lookup only; CRUD separation trial');
    continue;
  }
  if (embedded.has(folder.name)) {
    assert.ok(!files.includes(join(dir, 'module.ts')), `${folder.name}: embedded module should not have primary registration`);
    embeddedCount++;
    console.log(`PASS ${folder.name}: embedded UI controls`);
    continue;
  }
  const module = read(join(dir, 'module.ts'));
  const list = files.find(x => /\/pages\/[^/]+List\.tsx$/.test(x));
  const detail = files.find(x => /\/pages\/[^/]+Detail\.tsx$/.test(x));
  assert.ok(list && detail, `${folder.name}: primary pages`);
  const listSource = read(list);
  const detailSource = read(detail);
  assert.match(module, /styleKey:\s*['"]List['"]/);
  assert.match(module, /listSearchEnabled:\s*false/);
  assert.match(listSource, /<BsDataGrid\b/);
  assert.match(listSource, /mode="gridId"/);
  assert.match(listSource, /showToolbar:\s*false/);
  assert.match(listSource, /gridRef=/);
  assert.doesNotMatch(listSource, /<BsSection(?:Grid|Form)\b/);
  const hooks = files.filter(x => /\/hooks\/.*List.*\.tsx?$/.test(x)).map(read).join('\n');
  assert.match(hooks, /useAppPageGrid/);
  assert.match(hooks, /useBsPageHeader/);
  assert.match(hooks, /useWorkspaceCommands/);
  assert.match(detailSource, /<BsModuleDetailPage\b/);
  const forms = files.filter(x => /\/form\/.*DetailForm\.tsx$/.test(x)).map(read).join('\n');
  assert.match(forms, /BsFieldScope/);
  assert.match(forms, /BsPageColumns/);
  assert.match(forms, /BsSectionForm|LogInformationSection/);
  if (folder.name === 'users' || folder.name === 'applicationLogs') {
    assert.match(module, /ActionId\.Detail/);
    assert.match(hooks, /ActionId\.Detail/);
  }
  primaryCount++;
  console.log(`PASS ${folder.name}: direct GridId List, page hook, Detail shell/form, BS controls`);
}
assert.equal(primaryCount, 14);
assert.equal(embeddedCount, 2);
const gridIds = read(join(root, '../../packages/grid-query-core/src/application-grid-ids.mjs'));
assert.doesNotMatch(gridIds, /applicationLogGroups\s*:/);
console.log(`PASS ${primaryCount} primary modules, ${embeddedCount} embedded modules, ${tsxCount} module TSX files inspected`);
