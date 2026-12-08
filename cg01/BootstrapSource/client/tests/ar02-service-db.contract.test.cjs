const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../server/ptsOffice.Api');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const db = read('Infrastructure/Database/DbExecutor.cs');
const repo = read('Modules/Departments/Data/DepartmentRepository.cs');
const svc = read('Modules/Departments/Services/DepartmentService.cs');
const port = read('Modules/Departments/Data/IDepartmentRepository.cs');
const ctrl = read('Modules/Departments/Controllers/DepartmentsController.cs');
const program = read('Program.cs');
test('AR02 pilot: controller uses service for GET and writes, retains HTTP endpoints and logging', () => {
  assert.doesNotMatch(ctrl, /IDepartmentRepository|queries\./);
  for (const name of ['Get','Create','Patch','Delete']) assert.match(ctrl, new RegExp(`service\\.${name}Async`));
  assert.match(ctrl, /\[Route\("api\/departments"\)\]/);
  assert.match(ctrl, /TrackAsync/); assert.match(ctrl, /Failed\(error\); throw;/);
});
test('AR02 pilot: no explicit session or borrowed command plumbing in Department', () => {
  for (const text of [repo,svc,port]) assert.doesNotMatch(text, /IWriteSession|\.Borrow\(|\.Require\(|\.LockAsync\(/);
  assert.match(repo, /DepartmentRepository\(DbExecutor db/);
  assert.equal((repo.match(/EnsureTransaction\(masterData: true\)/g)||[]).length,2);
  assert.match(repo, /WITH \(UPDLOCK\)/); assert.match(repo, /OUTPUT \{output\}/);
});
test('AR02 pilot: two MasterData boundaries and row version before write parsing', () => {
  assert.equal((svc.match(/executor\.ExecuteMasterDataAsync</g)||[]).length,2);
  assert.ok(svc.indexOf('repository.GetForUpdateAsync') < svc.indexOf('command.ExpectedRowVersion'));
  assert.ok(svc.indexOf('command.ExpectedRowVersion') < svc.indexOf('DepartmentWriteRules.Patch'));
  assert.match(svc, /await repository.DeleteAsync\(id, ct\)/);
});
test('AR02 pilot: one scoped owning executor and same-instance alias', () => {
  assert.match(program, /AddScoped<DbExecutor>\(\);/);
  assert.match(program, /AddScoped<IWriteExecutor>\(sp => sp.GetRequiredService<DbExecutor>\(\)\);/);
  assert.doesNotMatch(program, /AddSingleton<DbExecutor>|AddScoped<IWriteExecutor, SqlWriteExecutor>/);
});
test('AR02 pilot: Dapper-shaped API, private transaction context and guard contracts', () => {
  for (const name of ['ExecuteScalarAsync','QueryAsync','QuerySingleAsync','QuerySingleOrDefaultAsync','QueryFirstAsync','QueryFirstOrDefaultAsync']) assert.match(db, new RegExp(`public Task<[^\\n]+ ${name}<T>\\(`));
  assert.match(db, /public Task<int> ExecuteAsync\(string sql/);
  assert.match(db, /AsyncLocal<TransactionFlow\?>/);
  assert.match(db, /MasterDataWrite.Lock\(connection, transaction, ct\)/);
  assert.match(db, /CloseAndDrainAsync\(\)/);
  assert.match(db, /RollbackAsync\(CancellationToken.None\)/);
  assert.match(db, /Parallel commands in one transaction/);
  assert.match(db, /Nested database transaction boundaries/);
  assert.match(db, /The database transaction has completed/);
});
test('AR02: legacy public session and borrowed APIs retired; guarded provider adapter retained', () => {
  const walk = dir => fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
  for(const file of walk(root).filter(f=>f.endsWith('.cs'))) assert.doesNotMatch(fs.readFileSync(file,'utf8'),/\bIWriteSession\b|\bSqlWriteExecutor\b|DbExecutor\.Borrow\(/,file);
  assert.match(db,/internal static class DbCommandAdapter/);
  assert.match(db,/internal async Task UseTransactionAsync/);
  for(const [folder,name] of [['Countries','Country'],['States','State'],['Cities','City'],['Skills','Skill'],['Roles','Role'],['Employees','Employee']]) {
    assert.match(read(`Modules/${folder}/Services/${name}Service.cs`),/ExecuteMasterDataAsync/);
    assert.match(read(`Modules/${folder}/Data/${name}Repository.cs`),/EnsureTransaction\(masterData: true\)/);
  }
});

// AR-02 continuation: the HTTP-to-service routing slice is independent of the
// native transaction migration gate. All persistence signatures remain intact.
const routing = require('./fixtures/ar02-service-routing.json');
test('AR02 routing: every formerly direct module controller uses its service', () => {
  assert.equal(routing.length, 17);
  const walk = dir => fs.readdirSync(dir, {withFileTypes:true}).flatMap(e => e.isDirectory() ? walk(path.join(dir,e.name)) : [path.join(dir,e.name)]);
  for (const file of walk(path.join(root,'Modules')).filter(f=>f.includes(`${path.sep}Controllers${path.sep}`)&&f.endsWith('.cs'))) {
    const text=fs.readFileSync(file,'utf8');
    assert.doesNotMatch(text,/\bI\w+Repository\s+\w+/g,file);
  }
  for (const entry of routing) {
    const text=read(entry.controller);
    assert.match(text,new RegExp(`\\b${entry.serviceType}\\s+${entry.serviceVar}\\b`),entry.controller);
    for (const file of [entry.controller,...entry.partial]) assert.doesNotMatch(read(file),new RegExp(`\\b${entry.oldVar}\\.`),file);
    for (const m of entry.methods) assert.ok([entry.controller,...entry.partial].some(f=>read(f).includes(`${entry.serviceVar}.${m.name}(`)),m.name);
  }
});
test('AR02 routing: all 38 moved read signatures and argument order match the repository', () => {
  assert.equal(routing.reduce((sum,x)=>sum+x.methods.length,0),38);
  for (const entry of routing) {
    const text=read(entry.service), repo=read(entry.repository);
    const contract=entry.interface?read(entry.interface):null;
    for (const m of entry.methods) {
      assert.ok(repo.includes(m.signature+';'),m.signature);
      if (contract) assert.ok(contract.includes(m.signature+';'),m.signature);
      assert.ok(text.includes('public async '+m.signature),m.signature);
      assert.ok(text.includes(`await ${entry.dependency}.${m.name}(${m.arguments})`),m.signature);
    }
  }
});
test('AR02 routing: only missing module read services added; existing access boundaries preserved', () => {
  for (const [folder,name] of [['ApplicationLogs','ApplicationLog'],['EntityTypes','EntityType'],['Toolbar','Toolbar']]) {
    assert.ok(program.includes(`AddScoped<ptsOffice.Api.Modules.${folder}.I${name}Service, ptsOffice.Api.Modules.${folder}.${name}Service>();`));
  }
  assert.match(read('Modules/ApplicationLogs/Controllers/ApplicationLogsController.cs'),/access\.Require\(User\)/);
  assert.match(read('Modules/Documents/Controllers/DocumentLifecycleController.cs'),/documents\.VersionContentAsync\(versionId, await access\.Require/);
  assert.match(read('Modules/Employees/Controllers/EmployeesController.cs'),/AccountActivationService activation/);
  assert.match(read('Modules/Users/Controllers/UserSecurityController.cs'),/UserManagementAccess access/);
});

test('AR02: Employee write sequence and shared guarded provider bridge preserved', () => {
  const service=read('Modules/Employees/Services/EmployeeService.cs');
  const save=service.slice(service.indexOf('private Task<EmployeeDto?> SaveCoreAsync'),service.indexOf('public async Task<bool> DeleteAsync'));
  const steps=['ExecuteMasterDataAsync','AuthorizeAsync','GetForUpdateAsync','ROW_VERSION_CONFLICT','ValidateReferencesAsync','PatchAsync','CreateAsync','SynchronizeAsync','NotifyManagerAssignedAsync'];
  const positions=steps.map(s=>save.indexOf(s));
  assert.ok(positions.every((p,i)=>p>=0&&(i===0||p>positions[i-1])));
  const employee=read('Modules/Employees/Data/EmployeeRepository.cs');
  assert.match(employee,/UseTransactionAsync\(\(db, tx, token\) => notifications\.CheckModuleWrite/);
  assert.match(employee,/DbCommandAdapter.ForOwnedConnection\(db, tx, token\)/);
  assert.match(read('Modules/Employees/Data/EmployeeAccountProvisioning.cs'),/UserAccountWriter.CreateAsync\(commands,/);
  assert.match(read('Modules/Employees/Data/EmployeeAccountProvisioning.cs'),/EnsureTransaction\(masterData: true\)/);
});
test('AR02: reusable related owner locks and preferences signal use their existing transaction policy', () => {
  const related=read('Infrastructure/RelatedRecords/RelatedRecordRepository.cs');
  assert.match(related,/masterData \? commands.ExecuteMasterDataAsync\(work, ct\) : commands.ExecuteAsync\(work, ct\)/);
  const preferences=read('Modules/Settings/Data/AccountPreferenceRepository.cs');
  assert.equal((preferences.match(/UseTransactionAsync\(\(db, tx, commandToken\) => NotificationWriter.PreferencesChanged/g)||[]).length,2);
  assert.match(read('Infrastructure/Database/MasterDataWrite.cs'),/@Resource=N'PTS.Office.MasterDataWrite'/);
  assert.match(read('Infrastructure/Database/MasterDataWrite.cs'),/@LockOwner=N'Transaction', @LockTimeout=10000/);
});
test('AR02: provider-owned log write remains independent, legacy executor source removed', () => {
  assert.equal(fs.existsSync(path.join(root,'Infrastructure/Database/SqlWriteExecutor.cs')),false);
  const writer=read('Services/Logging/ApplicationLogWriter.cs');
  assert.match(writer,/Enlist\s*=\s*false/);
  assert.match(writer,/DbCommandAdapter.ForOwnedConnection\(connection, null/);
  assert.doesNotMatch(writer,/DbExecutor commands|IWriteExecutor/);
});
