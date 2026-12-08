#!/usr/bin/env python3
"""Independent literal expansion, not native Scriban/Roslyn or SQL execution."""
from pathlib import Path
import csv, hashlib, json, re, zipfile
root=Path(__file__).resolve().parents[1]
pack=root/'Server/Templates/SmartOffice'
base=pack/'Skeleton/HRMS-Dec01/files'
out=root/'docs/v2/evidence/p06';out.mkdir(parents=True,exist_ok=True)
ref=root/'baseline/dec01/SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip'
assert hashlib.sha256(ref.read_bytes()).hexdigest()=='fcaa39ff24e58cfd5384a7c487718f9e1aabdd42332ac491c23ccac9a8ea6617'
manifest={a['templateKey']:a['template'] for a in json.loads((pack/'manifest.json').read_text())['artifacts']}
entries=[a for a in json.loads((pack/'Configuration/module-artifacts.json').read_text())['artifacts'] if a['moduleId']=='departments' and a['server']]
physical=next(x for x in json.loads((pack/'sql-physical-targets.json').read_text()) if x['moduleId']=='departments')
registration=next(x for x in json.loads((pack/'react-list-targets.json').read_text()) if x['moduleKey']=='departments')
assert registration['templateStyle']['detailedContractDocs']
snapshot=json.loads((root/'tests/fixtures/dec01-department/department.grid.snapshot.json').read_text())
limits={c['FieldName']:str(c['Length']) for c in snapshot['Columns'] if c.get('FieldName') and c.get('Length') is not None}
assert [limits[x] for x in ['code','name','cityName']]==['30','150','150']
name=registration['moduleName']; assert name=='Department'
values={'namespace':'ptsOffice.Api','module_name':name,'server_module_namespace':registration['serverModuleNamespace'],
        'query_doc':f'/// <summary>Provider-neutral projected {name} read contract.</summary>',
        'service_doc':f'/// <summary>Typed {name} write use cases; no HTTP/SQL types.</summary>\n',
        'write_doc':"/// <summary>\n/// Persistence operations participate in the write executor's single session.\n/// Implementations must not open or commit independent transactions here.\n/// </summary>",
        'query_operations':f'    Task<{name}Dto?> GetAsync(int id, CancellationToken ct);\n    Task<{name}OptionsResult> OptionsAsync({name}OptionsRequest request, CancellationToken ct);',
        'write_operations':f'    Task LockAsync(IWriteSession session, CancellationToken ct);\n    Task<{name}Dto?> GetForUpdateAsync(int id, IWriteSession session, CancellationToken ct);\n    Task<{name}Dto> CreateAsync({name}Write values, IWriteSession session, CancellationToken ct);\n    Task<{name}Dto> PatchAsync(int id, {name}Write values, IWriteSession session, CancellationToken ct);\n    Task<bool> DeleteAsync(int id, CancellationToken ct);'}
values.update({'limits.'+k:v for k,v in limits.items()})
normalize=lambda t:t.replace('\r\n','\n').rstrip()+'\n'
def cs_layout(t):
    # Roslyn adds blank lines between interface members; ignore blank lines only.
    return '\n'.join(line for line in normalize(t).splitlines() if line.strip())
def render(key,model):
    return normalize(re.sub(r'\{\{\s*model\.([\w.]+)\s*\}\}',lambda m:model[m[1]],(pack/manifest[key]).read_text()))
rows=[]; outputs={}; differences=0
with zipfile.ZipFile(ref) as z, zipfile.ZipFile(root/'baseline/SmartOffice_Latest_20261130.zip') as old:
    for a in entries:
        path=a['relativePath']; source='BTS_Office_Employee/'+path
        legacy=old.read(source).decode('utf-8-sig')
        assert hashlib.sha256(legacy.encode()).hexdigest()==a['baselineHash']
        assert cs_layout(render(a['templateKey'],values))==cs_layout(legacy),('legacy parity',path)
        if source not in z.namelist():
            assert path.endswith('DepartmentOptionsRequest.cs');print('Retired artifact excluded:',path);continue
        variant='dec01.departments.'+a['artifactType']; key=variant if variant in manifest else a['templateKey']
        actual=render(key,values); expected=z.read(source).decode('utf-8-sig'); assert cs_layout(actual)==cs_layout(expected),path
        differences+=key!=a['templateKey']; outputs[path]=actual
        target=out/'oracle'/path;target.parent.mkdir(parents=True,exist_ok=True);target.write_text(actual)
        rows.append(dict(ArtifactType=a['artifactType'],Path=path,Template=key,ReferenceSHA256=hashlib.sha256(expected.encode()).hexdigest(),OracleSHA256=hashlib.sha256(actual.encode()).hexdigest(),Result='MATCH excluding blank lines'))
        print('MATCH',path)
    assert len(outputs)==11 and differences==4
    ddl=render('sql.table',{'table_name':physical['tableName'],'definitions':',\n'.join('    '+d for d in physical['definitions'])})
    ddlpath='database/Tables/'+physical['tableFileName']; original=z.read('BTS_Office_Employee/'+ddlpath).decode('utf-8-sig')
    # Ignore whitespace outside literals, preserve every literal and SQL token.
    def sql_tokens(s):
        s=re.sub(r'(?m)^--[^\r\n]*','',s)
        return re.findall(r"N?'(?:''|[^'])*'|[A-Za-z_][A-Za-z_0-9]*|\d+|[^\s]",s)
    assert sql_tokens(ddl)==sql_tokens(original)
    assert (base/ddlpath).read_bytes()==z.read('BTS_Office_Employee/'+ddlpath)
    (out/'Department_Table_Review.sql').write_text(ddl)
    # Prove centralized options and Grid framework already live in retained Base, not generated.
    retained=['server/ptsOffice.Api/Modules/DropdownOptions/Controllers/DropdownOptionsController.cs','server/ptsOffice.Api/Modules/DropdownOptions/Infrastructure/DropdownOptionsHttpRequestReader.cs','server/ptsOffice.Api/Modules/DropdownOptions/Data/DropdownOptionsRepository.cs','database/StoredProcedures/SP_AppDropdownOptions_Get.sql','server/ptsOffice.Api/Modules/Grids/Data/GridRepository.cs','database/StoredProcedures/usp_Grid_Execute.sql']
    for path in retained:assert (base/path).read_bytes()==z.read('BTS_Office_Employee/'+path),path
    assert '"api/dropdown-options"' in (base/retained[0]).read_text()
    assert '["Department"]' in (base/retained[1]).read_text()
    assert 'dbo.SP_AppDropdownOptions_Get' in (base/retained[2]).read_text()
    assert re.search(r"N?'Department'",(base/retained[3]).read_text())
    assert 'settings.ExecutionProcedure' in (base/retained[4]).read_text()
    assert all('DepartmentOptionsResult' not in s and 'DepartmentOptionsRequest' not in s for s in outputs.values())
    service=next(s for p,s in outputs.items() if p.endswith('/DepartmentService.cs'))
    patch=service.split('public async Task<DepartmentDto?> PatchAsync')[1].split('public async Task<bool> DeleteAsync')[0]
    order=['executor.ExecuteAsync','writes.LockAsync','writes.GetForUpdateAsync','ExpectedRowVersion','DepartmentWriteRules.Patch','writes.PatchAsync']
    assert [patch.index(x) for x in order]==sorted(patch.index(x) for x in order)
    repo=next(s for p,s in outputs.items() if p.endswith('/DepartmentRepository.cs'))
    assert all(x in repo for x in ['UPDLOCK','SqlWriteExecutor.Require(session)','WHERE Id=@Id','INSERTED.RowVersion','OUTPUT {output}'])
    assert all(not (base/p).exists() for p in outputs)
    # Existing source has stale closed SQL dispatch profile: document, don't deploy.
    assert physical['optionProcedure']=='SP_AppOptions_Get' and not (base/'database/StoredProcedures/SP_AppOptions_Get.sql').exists()
with (out/'Backend_Artifact_Review.csv').open('w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
print('PASS: 11 C# literal outputs, 12 legacy template outputs, physical DDL token parity, central options/Grid source and transaction-flow checks. No C# compilation or SQL execution.')
