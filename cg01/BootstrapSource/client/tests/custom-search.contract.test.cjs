const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Execute the real pure TS modules without browser or API dependencies.
const root = path.resolve(__dirname, '..');
const cache = new Map();
function load(file) {
  const resolved = [file, `${file}.ts`, `${file}.tsx`].find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
  if (!resolved) throw Error(`Cannot resolve ${file}`);
  if (resolved.endsWith('.mjs')) return require(resolved);
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const module = { exports: {} };
  cache.set(resolved, module);
  const output = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX }, reportDiagnostics: true });
  assert.equal(output.diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0, resolved);
  const localRequire = id => id.endsWith('/data/applicationLog.service') ? { defaultLogFilters: () => ({ fromUtc: '2026-11-01T00:00:00Z', toUtc: '2026-11-02T00:00:00Z', module: '', source: '', search: '', logType: '', eventKind: '', userId: '', statusCode: '' }), applicationLogService: { apply: async (filters) => ({ token: 'test-token', expiresUtc: '2026-11-02T04:00:00Z', filters }) } } : id.startsWith('.') ? load(path.resolve(path.dirname(resolved), id)) : id === 'my-bs-controls' ? { readTemporalKind: () => undefined } : require(id);
  new Function('require', 'module', 'exports', output.outputText)(localRequire, module, module.exports);
  return module.exports;
}
const src = name => load(path.join(root, 'src', name));
const { buildCustomCriteria: build, validateDefinition, validateMetadata, encodeApplied, decodeApplied, mapCustomSearchQuery, combineCriteria } = src('framework/search/custom/customSearchCriteria');
const { resolveCustomSearchForms } = src('framework/search/custom/customSearchRegistry');
const { customSearchScope, customDialogKey, isCustomDialogKey } = src('framework/search/custom/customSearchScope');
const { toNumericRequest, toNumericDistinctRequest, toNumericExportRequest } = src('framework/gridById/gridQuery.mapping');
const { employeeSearchForm1Definition: first } = src('modules/employee/search/employeeSearchForm1.config');
const { employeeSearchForm2Definition: second } = src('modules/employee/search/employeeSearchForm2.config');
const draft = (definition, values) => ({ ...definition.initialValues, ...values });
const query = { page: 2, pageSize: 25, sort: [{ columnId: '83702', direction: 'asc' }], filters: { columns: { '83708': { selectedValues: ['true'] } }, advanced: { id: 'grid', combinator: 'and', rules: [] } }, search: 'local' };
const employee = { listScope: 'collection' };
const leaf = { kind: 'list', topSearch: { kind: 'gridId', gridId: 1010 }, customSearchForms: [first, second] };
const nav = { workspace: 'main', parentId: 1, childId: 2, contextIds: { employee: 99, other: 4 } };
const ctx = { source: 'server', baseUrl: '/api', scopeKey: 'db' };
const scope = (n = nav, c = ctx, u = 7, r = 1) => customSearchScope(n, 1010, c, u, r, 'employee');
const metadata = { GridId: 1010, RowIdColumnId: 83701, Tables: [{ Columns: [...first.fields, ...second.fields].map(field => ({ ColumnId: field.columnId, DataType: field.valueKind, Selectable: true })) }] };

test('both actual definitions and numeric column mappings', () => {
  validateDefinition(first); validateDefinition(second);
  assert.equal(first.gridId, 1010); assert.equal(second.gridId, 1010);
  assert.deepEqual(first.fields.map(f => f.columnId), [83703, 83702, 83704, 83705, 83706, 83707]);
  assert.deepEqual(second.fields.map(f => f.columnId), [83708, 83717, 83717, 83725, 83731]);
});
test('registered forms only on eligible collection grid', () => {
  assert.deepEqual(resolveCustomSearchForms(employee, leaf, 'main'), [first, second]);
  for (const invalid of [{ ...leaf, kind: 'detail' }, { ...leaf, topSearch: { kind: 'normal' } }, { ...leaf, requiresRecord: true }, { ...leaf, toolbar: 'page' }]) assert.deepEqual(resolveCustomSearchForms(employee, invalid, 'main'), []);
  assert.deepEqual(resolveCustomSearchForms({ ...employee, requiredContexts: ['owner'] }, leaf, 'main'), []);
});
test('duplicate and cross-grid registrations fail closed', () => {
  assert.throws(() => resolveCustomSearchForms(employee, { ...leaf, customSearchForms: [first, first] }, 'main'));
  assert.throws(() => resolveCustomSearchForms(employee, { ...leaf, topSearch: { kind: 'gridId', gridId: 1002 } }, 'main'));
});
test('another collection module can register without Employee-specific code', () => {
  const definition = { ...first, id: 'other-search', gridId: 4444 };
  assert.deepEqual(resolveCustomSearchForms(employee, { ...leaf, topSearch: { kind: 'gridId', gridId: 4444 }, customSearchForms: [definition] }, 'main'), [definition]);
});
test('blank values omitted and blank form rejected', () => {
  assert.equal(build(first, draft(first, { fullName: '   ' })).valid, false);
  assert.equal(build(first, draft(first, { fullName: '  Rahul  ', phone: '  ' })).criteria.rules.length, 1);
});
test('exact numeric GridId payload preserves Unicode and punctuation', () => {
  const built = build(first, draft(first, { fullName: "O'Neil मराठी", employeeCode: ' EMP ' }));
  assert.equal(built.valid, true);
  const request = toNumericRequest(1010, mapCustomSearchQuery(query, undefined, built.criteria));
  assert.equal(request.GridId, 1010); assert.equal(request.PageNumber, 3); assert.equal(request.PageSize, 25);
  assert.deepEqual(request.Criteria.Advanced.Rules.map(r => [r.ColumnId, r.Operator, r.Value]), [[83703, 'contains', 'EMP'], [83702, 'contains', "O'Neil मराठी"]]);
  assert.deepEqual(request.Filters.Columns['83708'].SelectedValues, ['true']);
});
test('false and zero survive optional field normalization', () => {
  const built = build(second, draft(second, { active: 'false', departmentId: '0' }));
  assert.equal(built.valid, true);
  assert.deepEqual(built.criteria.rules.map(r => r.value), ['false', '0']);
});
test('invalid booleans, numbers, dates and oversize text rejected', () => {
  for (const [key, value] of [['active', 'no'], ['departmentId', '1.5'], ['departmentId', '9223372036854775808'], ['birthDateFrom', '2025-02-29'], ['birthDateTo', '2026-13-01']]) assert.equal(build(second, draft(second, { [key]: value })).valid, false, key);
  assert.equal(build(first, draft(first, { fullName: 'x'.repeat(501) })).valid, false);
});
test('one-sided date, leap date and reverse bounds', () => {
  assert.equal(build(second, draft(second, { birthDateFrom: '2024-02-29' })).valid, true);
  assert.equal(build(second, draft(second, { birthDateTo: '2026-01-01' })).valid, true);
  assert.equal(build(second, draft(second, { birthDateFrom: '2026-02-01', birthDateTo: '2026-01-01' })).valid, false);
});
test('exact decimal range avoids JS number precision loss', () => {
  const def = { ...first, initialValues: { min: '', max: '' }, fields: [{ field: 'min', value2Field: 'max', columnId: 1, valueKind: 'decimal', operator: 'between' }] };
  assert.equal(build(def, { min: '9007199254740992.11', max: '9007199254740992.12' }).valid, true);
  assert.equal(build(def, { min: '9007199254740992.12', max: '9007199254740992.11' }).valid, false);
  assert.equal(build(def, { min: '1', max: '' }).valid, false);
});
test('unknown fields, duplicate mappings and unsupported operators rejected', () => {
  assert.throws(() => build(first, { fullName: 'x', unknown: 'y' }));
  assert.throws(() => validateDefinition({ ...first, fields: [...first.fields, first.fields[0]] }));
  assert.throws(() => validateDefinition({ ...first, fields: [{ ...first.fields[0], operator: 'bogus' }, ...first.fields.slice(1)] }));
});
test('chooser metadata validates IDs and compatible datatypes', () => {
  validateMetadata(first, metadata); validateMetadata(second, metadata);
  assert.throws(() => validateMetadata(first, { ...metadata, GridId: 1 }));
  assert.throws(() => validateMetadata(first, { ...metadata, RowIdColumnId: 83703 }));
  for (const changes of [{ Selectable: false }, { IsRowId: true }, { DataType: 'date' }]) assert.throws(() => validateMetadata(first, { ...metadata, Tables: [{ Columns: metadata.Tables[0].Columns.map(c => c.ColumnId === 83703 ? { ...c, ...changes } : c) }] }));
});
test('stored draft restored only for matching form revision', () => {
  const stored = encodeApplied(first, draft(first, { fullName: 'Sam' }));
  assert.equal(decodeApplied([first, second], stored).draft.fullName, 'Sam');
  assert.equal(decodeApplied([second], stored), undefined);
  assert.equal(decodeApplied([first], { ...stored, revision: 'old' }), undefined);
  assert.equal(decodeApplied([first], { ...stored, draftJson: '{' }), undefined);
  assert.equal(decodeApplied([first], undefined), undefined);
});
test('Navbar OR scope AND custom scope; sort, row filters and advanced filters preserved', () => {
  const navbar = { text: 'a', criteria: { id: 'navbar', combinator: 'or', rules: [{ id: 'n', columnId: '83702', operator: 'contains', value: 'a' }] } };
  const custom = build(second, draft(second, { active: 'false' })).criteria;
  const mapped = mapCustomSearchQuery(query, navbar, custom);
  assert.equal(mapped.search, ''); assert.equal(mapped.criteriaAdvanced.combinator, 'and');
  assert.deepEqual(mapped.criteriaAdvanced.rules, [navbar.criteria, custom]);
  assert.equal(mapped.filters, query.filters); assert.equal(mapped.sort, query.sort);
  assert.deepEqual(mapCustomSearchQuery(query, navbar, undefined).criteriaAdvanced, navbar.criteria);
  assert.equal(combineCriteria(undefined), undefined);
});
test('query, distinct and export share identical criteria', () => {
  const mapped = mapCustomSearchQuery(query, undefined, build(first, draft(first, { fullName: 'a' })).criteria);
  const request = toNumericRequest(1010, mapped);
  assert.deepEqual(toNumericDistinctRequest(1010, { ...mapped, columnId: '83702' }).Criteria, request.Criteria);
  assert.deepEqual(toNumericExportRequest(1010, { ...mapped, format: 'csv' }).Criteria, request.Criteria);
});
test('page scope isolates accounts, sessions, sources, workspaces and foreign context', () => {
  assert.equal(scope(), scope({ ...nav, contextIds: { other: 4, employee: 500 } }));
  for (const different of [scope(nav, ctx, 8), scope(nav, ctx, 7, 2), scope(nav, { ...ctx, baseUrl: '/other' }), scope(nav, { ...ctx, scopeKey: 'other' }), scope({ ...nav, workspace: 'other' }), scope({ ...nav, childId: 3 }), scope({ ...nav, contextIds: { employee: 99, other: 5 } })]) assert.notEqual(scope(), different);
  assert.notEqual(customDialogKey(scope(), first.id), customDialogKey(scope(), second.id));
  assert.equal(isCustomDialogKey(customDialogKey(scope(), first.id)), true);
  assert.equal(isCustomDialogKey('legacy-search'), false);
});
test('authored forms use shared BS layout and controls; both registered', () => {
  for (const name of ['EmployeeSearchForm1', 'EmployeeSearchForm2']) {
    const text = fs.readFileSync(path.join(root, 'src/modules/employee/search', `${name}.tsx`), 'utf8');
    for (const token of ['BsFieldScope', 'BsFormProvider', 'BsPageColumns', 'BsPageColumn xl={6}', 'BsSectionForm', 'app-section-fields']) assert.ok(text.includes(token), `${name}: ${token}`);
    assert.doesNotMatch(text, /<(input|select|button|textarea)\b/);
  }
  const registration = fs.readFileSync(path.join(root, 'src/modules/employee/module.ts'), 'utf8');
  assert.match(registration, /customSearchForms:\s*\[employeeSearchForm1Definition, employeeSearchForm2Definition\]/);
  assert.match(registration, /listSearchEnabled:\s*false/);
});

const { applicationLogSearchForm1Definition: logs, toLogFilters } = src('modules/applicationLogs/search/applicationLogSearchForm1.config');
test('protected log search registers without enabling Navbar search', () => {
  validateDefinition(logs);
  assert.deepEqual(resolveCustomSearchForms(employee, { kind:'list', customSearchForms:[logs] }, 'main'), [logs]);
  assert.deepEqual(resolveCustomSearchForms(employee, { kind:'detail', customSearchForms:[logs] }, 'main'), []);
});
test('log filter bounds and optional fields', () => {
  const initial = logs.contextAdapter.initialDraft();
  assert.equal(build(logs, initial).valid, true);
  for (const change of [{fromUtc:'bad'}, {toUtc:'2027-01-01T00:00:00Z'}, {statusCode:'99'}, {userId:'0'}, {logType:'other'}, {module:'x'.repeat(129)}]) {
    assert.equal(build(logs, {...initial,...change}).valid,false);
  }
  assert.deepEqual(toLogFilters({...initial,module:'Employee',search:'request-id'}).search,'request-id');
});
test('protected adapter prepares token and preserves draft in memory encoding', async () => {
  const initial = {...logs.contextAdapter.initialDraft(),module:'Employee',statusCode:'500'};
  assert.equal(build(logs, initial).criteria.rules.length,0);
  const context = await logs.contextAdapter.prepare(initial,new AbortController().signal);
  assert.equal(context.contextIds.logQuery,'test-token');
  assert.equal(decodeApplied([logs],encodeApplied(logs,initial)).draft.module,'Employee');
});
