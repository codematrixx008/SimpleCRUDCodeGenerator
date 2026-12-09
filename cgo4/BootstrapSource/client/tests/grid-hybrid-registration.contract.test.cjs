const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const sql = read('database/StoredProcedures/001_USP_Grid_ExecuteCore.sql');
const dispatch = read('database/StoredProcedures/USP_Grid_Execute.sql');
const api = 'server/ptsOffice.Api/';
const data = api + 'Modules/Grids/Data/';
const repo = read(data + 'GridRepository.cs');
const loader = read(data + 'GridMetadataLoader.cs');
const pref = read(data + 'GridPreferenceRepository.cs');
const cache = read(data + 'GridMetadataCache.cs');
const inventory = read('docs/grids/Grid_Registration_Inventory.tsv').trim().split('\n').slice(1).map(row => row.split('\t'));
const standards = [1010,1011,1012,1013,1014,1015];
const seedDir = path.join(root, 'database/SeedData');
const seeds = fs.readdirSync(seedDir).filter(n => n.endsWith('.sql')).map(n => read('database/SeedData/' + n));

test('exact 38-ID inventory, only six Standard candidates, reserved and retired absent', () => {
  assert.equal(inventory.length, 38);
  assert.deepEqual(inventory.map(r=>+r[0]), Array.from({length:39},(_,i)=>1003+i).filter(i=>i!==1023));
  assert.deepEqual(inventory.filter(r=>r[3]==='Standard').map(r=>+r[0]), standards);
  assert.equal(inventory.filter(r=>r[3]==='Specialized').length,32);
  for(const [id,,rootId,mode,route] of inventory) {
    assert.match(read('database/Verification/GridRegistration.sql'),new RegExp(`\\(${id},${rootId},'${mode}',${route?`'${route}'`:'NULL'}\\)`));
  }
});
test('all persistent Grid seed insert statements explicitly specify execution registration', () => {
  let inserts=0;
  for(const seed of seeds) for(const match of seed.matchAll(/INSERT dbo\.AppGrids\(([^)]+)\)/g)) {
    assert.ok(match[1].includes('ExecutionMode')&&match[1].includes('ExecutionRouteKey'));
    inserts++;
  }
  assert.equal(inserts,14);
  const gridSeed=read('database/SeedData/005_GridMetadata.sql');
  for(const id of standards) assert.match(gridSeed,new RegExp(`\\(${id},[^\\n]+,'Standard',NULL\\)`));
  assert.match(read('database/Tables/007_AppTables.sql'),/IsStandardGridSource\s+BIT\s+NOT NULL DEFAULT 0/);
  assert.match(read('database/Tables/021_AppGrids.sql'),/GridId BETWEEN 1010 AND 1015 OR GridId > 1041/);
});
test('all specialized route families are static procedure calls with exact legacy ID scope', () => {
  const branches=[...dispatch.matchAll(/IF @Route='([^']+)' AND @GridId IN \(([^)]+)\)\s+BEGIN\s+([\s\S]*?)\n    END;/g)];
  assert.equal(branches.length,9);
  for(const [,route,raw,body] of branches) {
    const expected=inventory.filter(r=>r[4]===route).map(r=>+r[0]);
    assert.deepEqual(raw.split(',').map(Number),expected);
    const proc=route==='LiveSpecialized'?'LiveApplication':route;
    assert.match(body,new RegExp(`EXEC dbo\\.USP_${proc}Grid_Execute`));
    if (['Attachment','ApplicationLogs','Notification'].includes(route)) assert.match(body,/IF @Operation=N'ExportRows' THROW/);
    else assert.match(body,/@ExportMaxRows=@ExportMaxRows/);
  }
  assert.doesNotMatch(dispatch,/sp_executesql|EXEC\s*\(/i);
  assert.match(dispatch,/THROW 51202,'Invalid Grid execution route'/);
});
test('query and export transports share one validated SQL entry point without a metadata preflight', () => {
  assert.doesNotMatch(repo,/ProcedureFor\(|QueryMultipleAsync|FROM dbo\.AppGrids/);
  assert.match(repo,/var procedure = settings\.ExecutionProcedure/);
  assert.match(repo,/ExecuteAsync\(procedure, parameters, CommandType\.StoredProcedure\)/);
  assert.match(repo,/new SqlCommand\(settings\.ExecutionProcedure, db\)/);
  assert.match(repo,/await consume\(reader\)/);
  assert.match(repo,/gridId == 1026/);
  assert.match(repo,/localUser != demoUserId/);
  assert.match(repo,/ex\.Number == 51202/);
});
test('SQL Standard source validation requires explicit approved table and strict unique nonnull INT row key', () => {
  for(const text of ['t.IsStandardGridSource=1','g.RowIdColumnId=t.PrimaryKeyColumnId','c.is_nullable=0',"TYPE_NAME(c.system_type_id)=N'int'",'i.has_filter=0','i.is_hypothetical=0','i.is_unique=1','key_ordinal>0)=1','Standard Grid requires exactly one root source','Protected Standard root','Invalid Standard soft-delete column','Invalid Standard projection type']) assert.ok(sql.includes(text),text);
  assert.match(sql,/N' FROM dbo\.'\+QUOTENAME\(@TableName\)/);
  assert.match(sql,/QUOTENAME\(@SoftDelete\)\+N'=0 '/);
  assert.match(sql,/IF @Projection IS NULL OR @From IS NULL THROW/);
  assert.doesNotMatch(sql,/WHEN 101[0-5] THEN N' FROM dbo\./);
});
test('unregistered, duplicate, wrong-root and future export requests fail closed at SQL boundary', () => {
  for(const source of [sql,dispatch]) assert.match(source,/LOWER\(\[key\]\)=N'gridid'\)<>1/);
  assert.match(sql,/@GridId<>@ExpectedGridId/);
  assert.match(sql,/IF @GridId>1041 AND @Operation IN \(N'Export',N'ExportRows'\)/);
  assert.match(sql,/IF NOT \(@GridId BETWEEN 1010 AND 1015 OR @GridId BETWEEN 1042 AND 1999\)/);
  assert.match(sql,/a\.TableId<>@RootTableId/);
  assert.match(sql,/Invalid standalone list context/);
});
test('specialized SQL scope checks and old formatting/projections retained', () => {
  for(const text of ['NotificationUserState(@GroupId','SenderUserId=@UserId','AddressDirectory=1','r.EntityTypeId=@EntityTypeId','CurrentSessionRecordId']) {
    if(text==='CurrentSessionRecordId') assert.ok(repo.includes(text)); else assert.ok(sql.includes(text),text);
  }
  assert.match(sql,/WHEN a\.DataType=N'datetime'/);
  assert.match(sql,/a\.ColumnName=N'RecordedAt'/);
  assert.match(sql,/a\.DataType=N'decimal'/);
  assert.match(sql,/Administration exports are not enabled/);
  assert.match(sql,/Diagnostic or attachment exports are disabled/);
  assert.match(sql,/Streaming export is not enabled for this route/);
});
test('typed GridQuery settings preserve limits, actual execution timeouts, and fail closed procedure validation', () => {
  const config=JSON.parse(read(api+'appsettings.json')).GridQuery;
  assert.equal(config.MaxPageSize,250);assert.equal(config.DistinctValuesLimit,500);assert.equal(config.MaxExportRows,50000);
  assert.equal(config.ExecutionTimeoutSeconds,120);assert.equal(config.DiagnosticTimeoutSeconds,10);assert.equal(config.MetadataTimeoutSeconds,30);
  assert.equal(config.ExecutionProcedure,'dbo.USP_Grid_Execute');assert.equal(config.MetadataCache.Enabled,false);
  assert.match(read(api+'Configuration/AppOptions.cs'),/ExecutionProcedure == "dbo\.USP_Grid_Execute"/);
  assert.match(read(api+'Program.cs'),/\.ValidateOnStart\(\)/);
});
test('metadata loader uses approved Standard roots, actual types, readonly snapshots, and specialized allowlists', () => {
  assert.match(loader,/ValidateStandard\(c\)/);
  assert.match(loader,/!table\.IsStandardGridSource/);
  assert.match(loader,/x\.IsUnique && !x\.IsNullable && x\.IsTable/);
  assert.match(loader,/IsCompatibleType\(col\.DataType, x\.SqlType\)/);
  assert.match(loader,/\.ToList\(\)\.AsReadOnly\(\)/);
  assert.doesNotMatch(loader,/101[0-5] => \(/);
  assert.match(loader,/Unapproved account column/);
  assert.match(loader,/Unapproved notification column/);
});
test('only structural snapshots are cached; bounded size, expiry, scope/version key, cancellation and coalescing', () => {
  assert.match(cache,/SizeLimit = options\.CurrentValue\.MetadataCache\.MaximumEntries/);
  assert.match(cache,/Enumerable\.Range\(0, 64\)/);
  assert.match(cache,/settings\.Enabled \|\| version\.ExecutionMode != "Standard"/);
  assert.match(cache,/SHA256\.HashData/);
  assert.match(cache,/version\.SchemaVersion/);
  assert.match(cache,/catalog\.Grid != version/);
  assert.match(cache,/ct\.ThrowIfCancellationRequested\(\)/);
  assert.match(cache,/AbsoluteExpirationRelativeToNow/);
  assert.doesNotMatch(cache,/StoredGridPreference|UserId|SqlDataReader/);
});
test('preference reads batch authoritative version and account override, writes still validate inside serializable transaction', () => {
  const effective=pref.slice(pref.indexOf('public async Task<object> Effective'),pref.indexOf('internal static object Wire'));
  assert.equal([...effective.matchAll(/QueryMultipleAsync\(/g)].length,1);
  assert.match(effective,/IsActive=1/);
  assert.match(effective,/SELECT PreferenceJson,RowVersion FROM dbo\.AppGridUserPreferences WHERE GridId=@GridId AND UserId=@UserId/);
  assert.match(effective,/catalog\.Grid != version/);
  const writes=pref.slice(pref.indexOf('public async Task<object> Save'));
  assert.equal([...writes.matchAll(/IsolationLevel\.Serializable/g)].length,2);
  assert.equal([...writes.matchAll(/_metadata\.LoadAsync\(db, (?:transaction|tx), gridId, ct\)/g)].length,2);
  assert.doesNotMatch(writes,/metadataCache\.GetAsync/);
  assert.match(writes,/UPDLOCK,HOLDLOCK/);
  assert.match(writes,/Preference version conflict/);
});
test('fresh setup includes registration verification but excludes test-only schema and data', () => {
  const combined=read('database/Utilities/Combined_Setup.sql').replace(/\r\n/g,'\n');
  for(const file of ['StoredProcedures/USP_Grid_Execute.sql','StoredProcedures/001_USP_Grid_ExecuteCore.sql','Verification/GridRegistration.sql']) assert.ok(combined.includes(read('database/'+file).trim()),file);
  assert.doesNotMatch(combined,/CREATE TABLE dbo\.GridReuseSample/);
  const fixture=read('server/tests/GridReuse.SqlSmoke/GridReuseSample.sql');
  assert.match(fixture,/DB_NAME\(\)<>N'SmartOffice_GridReuseTest'/);
  assert.match(fixture,/UPDATE dbo\.AppGrids SET SchemaVersion=2/);
  assert.match(fixture,/Unexpected unapproved source access/);
});

test('Users preference allowlist matches existing seeded and SQL-authorized projection without adding new account fields', () => {
  const seed = read('database/SeedData/019_UsersRolesMetadata.sql');
  assert.match(seed, /\(1024,84704,N'Email'/);
  const actual = loader.match(/c\.Grid\.GridId == 1024[^\n]+new\[\] \{ ([^}]+) \}/)[1];
  const sqlAllowed = sql.match(/@GridId=1024 AND EXISTS[^\n]+ColumnName NOT IN \(([^)]+)\)/)[1];
  assert.deepEqual([...actual.matchAll(/"([^"]+)"/g)].map(x=>x[1]), [...sqlAllowed.matchAll(/N'([^']+)'/g)].map(x=>x[1]));
  assert.doesNotMatch(actual,/EmployeeId|PasswordHash|SecurityStamp/);
});
