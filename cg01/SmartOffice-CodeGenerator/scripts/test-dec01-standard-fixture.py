#!/usr/bin/env python3
"""Independent literal-template oracle and source audit; not native C# rendering or a deployment."""
from pathlib import Path
import json, re, subprocess, hashlib, zipfile, shutil

root = Path(__file__).resolve().parents[1]
pack = root/'Server/Templates/SmartOffice'
base = pack/'Skeleton/HRMS-Dec01/files'
out = root/'docs/v2/evidence/p08-standard'
out.mkdir(parents=True, exist_ok=True)
entities = json.loads((root/'tests/fixtures/dec01-standard/modules.json').read_text())
manifest = {a['templateKey']:a['template'] for a in json.loads((pack/'manifest.json').read_text())['artifacts']}
assert len(manifest) == len(json.loads((pack/'manifest.json').read_text())['artifacts'])
seed = '\n'.join(p.read_text(encoding='utf-8-sig') for p in (base/'database/SeedData').glob('*.sql'))
seed_tokens = set(map(int, re.findall(r'(?<![\w.])\d+(?![\w.])', seed)))
assert len(entities) == 2
seen = set()
module_results = []
fixture_layouts=[]

def render(key, values):
    template = (pack/manifest[key]).read_text()
    result = re.sub(r'\{\{\s*model\.([\w.]+)\s*\}\}', lambda m: values[m[1]], template)
    assert not re.search(r'\{\{\s*(model\.|for |if |end)', result), key
    return result.rstrip()+'\n'

def write(path, value):
    dest = out/'oracle'/path
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(value)

# Confirm no Base or Department output path collision, including Windows casing.
base_paths={p.relative_to(base).as_posix().lower() for p in base.rglob('*') if p.is_file()}
with zipfile.ZipFile(root/'baseline/dec01/SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip') as z:
    reference_paths={p.removeprefix('BTS_Office_Employee/').lower() for p in z.namelist() if not p.endswith('/')}
for e in entities:
    n=e['name']; lo=n[0].lower()+n[1:]; t=e['tableId']; g=e['gridId']; p=e['pageId']; fields=e['fields']; key=e['tableName'][0].lower()+e['tableName'][1:]
    assert not e['dependencies'] and re.fullmatch(r'[A-Z][A-Za-z0-9_]*',n) and re.fullmatch(r'[A-Z][A-Za-z0-9_]*',e['tableName'])
    identity=e['reviewIdentity']; pk=identity['primaryKeyColumnId']; list_tab=identity['listTabId']; detail_tab=identity['detailTabId']; section=identity['sectionId']; section_layout=identity['sectionLayoutId']
    assert identity['parentTabId']==p
    ids={t,g,p,list_tab,detail_tab,pk,section,section_layout,*[f['columnId'] for f in fields]}
    assert len(ids)==8+len(fields) and not ids.intersection(seen) and not ids.intersection(seed_tokens), (n,ids.intersection(seed_tokens))
    seen.update(ids)
    assert not re.search(r'\b'+re.escape(e['tableName'])+r'\b',seed,re.I)
    for f in fields:
        ph=f['physicalName']; wire=f['fieldName']; length=f['physicalMaxLength']
        assert f['dataType']=='text' and f['controlType']=='TXT' and wire==ph[0].lower()+ph[1:]
        assert 1<=f['physicalMinLength']<=length<=4000 and f['sqlDefinition']==f'{ph} NVARCHAR({length}) '+('NULL' if f['nullable'] else 'NOT NULL')
    assert len({f['physicalName'].lower() for f in fields})==len(fields)
    assert sum(f['fieldName']=='name' and not f['nullable'] for f in fields)==1
    # Explicit input metadata projection only (not a saved Designer document).
    # Fixture identity is not proof of availability in the user's live database.
    root_id=1000000+t*100; parent_id=root_id+1; list_id=root_id+2; detail_id=root_id+3
    layout=[{'layoutId':root_id,'layoutType':'Page','parentLayoutId':None,'pageId':p},
            {'layoutId':parent_id,'layoutType':'Tab','parentLayoutId':root_id,'tabId':p,'tabType':'Parent'},
            {'layoutId':list_id,'layoutType':'Tab','parentLayoutId':parent_id,'tabId':list_tab,'tabType':'List'},
            {'layoutId':detail_id,'layoutType':'Tab','parentLayoutId':parent_id,'tabId':detail_tab,'tabType':'Detail'},
            {'layoutId':section_layout,'layoutType':'Section','parentLayoutId':detail_id,'sectionId':section}]
    layout.extend({'layoutId':root_id+5+i,'layoutType':'Control','parentLayoutId':section_layout,'columnId':f['columnId']} for i,f in enumerate(fields))
    fixture_layouts.append({'module':n,'tableId':t,'primaryKeyColumnId':pk,'isStandardGridSource':True,'gridId':g,'executionMode':'Standard','executionRouteKey':None,'openTabId':detail_tab,'gridColumns':[pk]+[f['columnId'] for f in fields], 'layout':layout})
    # Independent literal expansion of the seven changed backend templates and three unchanged contracts.
    cols=[f['physicalName'] for f in fields]; wires=[f['fieldName'] for f in fields]
    pairs=[(f['physicalName'],f['fieldName'], 'string?' if f['nullable'] else 'string') for f in fields]
    values={'namespace':'ptsOffice.Api','server_module_namespace':e['tableName'],'module_name':n,'module_lower':lo,'module_key':key,
      'table_name':e['tableName'],'dto_parameters':', '.join(f'{typ} {ph}' for ph,w,typ in pairs),
      'request_properties':'\n'.join(f'    public string? {ph} {{ get; init; }}' for ph,w,typ in pairs),
      'patch_parameters':', '.join(f'FieldChange<string?> {ph}' for ph,w,typ in pairs),
      'allowed_fields':', '.join(json.dumps(w) for w in wires),
      'reader_fields':'\n'.join(f'        var {w} = read.Text("{w}", allowNull: {str(f["nullable"]).lower()});' for f,w in zip(fields,wires)),
      'create_properties':',\n'.join(f'            {ph} = {w}.Value' for ph,w,typ in pairs),
      'patch_values':', '.join(wires),
      'create_values':', '.join(f'command.Request.{ph}'+('!' if typ=='string' else '') for ph,w,typ in pairs),
      'patch_merge_values':', '.join(f'command.{ph}.IsSpecified ? command.{ph}.Value'+('!' if typ=='string' else '')+f' : current.{ph}' for ph,w,typ in pairs),
      'validation':'\n'.join(f'        if ({cond})\n            MasterDataScalarRules.Fail("{f["fieldName"]}", "Enter text of {f["physicalMinLength"]}–{f["physicalMaxLength"]} characters.");' for f in fields for value in ['values.'+f['physicalName']] for check in [f'string.IsNullOrWhiteSpace({value}) || {value}.Length < {f["physicalMinLength"]} || {value}.Length > {f["physicalMaxLength"]}'] for cond in [(value+' is not null && ('+check+')') if f['nullable'] else check]),
      'projection':'Id, '+', '.join(f'[{c}]' for c in cols),'output_projection':'INSERTED.Id, '+', '.join(f'INSERTED.[{c}]' for c in cols),
      'write_columns':', '.join(f'[{c}]' for c in cols),'write_parameters':', '.join('@'+c for c in cols),
      'update_assignments':', '.join(f'[{c}]=@{c}' for c in cols),'write_arguments':', '.join('values.'+c for c in cols),
      'query_doc':'/// <summary>Provider-neutral application read contract.</summary>','service_doc':'','write_doc':'/// <summary>All coordinated Save operations share the executor\'s SQL session.</summary>',
      'write_operations':'\n'.join(['    Task LockAsync(IWriteSession session, CancellationToken ct);',f'    Task<{n}Dto?> GetForUpdateAsync(int id, IWriteSession session, CancellationToken ct);',f'    Task<{n}Dto> CreateAsync({n}Write values, IWriteSession session, CancellationToken ct);',f'    Task<{n}Dto> PatchAsync(int id, {n}Write values, IWriteSession session, CancellationToken ct);','    Task<bool> DeleteAsync(int id, CancellationToken ct);'])}
    variants={'SimpleModels':n+'Models.cs','SimpleRequests':n+'Requests.cs','SimpleReader':n+'HttpRequestReader.cs','SimpleRepository':n+'Repository.cs','QueryContract':'I'+n+'Queries.cs','TransactionalService':n+'Service.cs','CrudController':e['tableName']+'Controller.cs'}
    shared={'SimpleRules':n+'WriteRules.cs','ServiceContract':'I'+n+'Service.cs','WriteContract':'I'+n+'WriteRepository.cs'}
    server={f:render('dec01.standard.'+k,values) for k,f in variants.items()}
    server.update({f:render('shared.'+k,values) for k,f in shared.items()})
    assert len(server)==10 and all('Department' not in s and '/options' not in s and 'OptionsRequest' not in s and 'OptionsResult' not in s for s in server.values())
    repo=server[n+'Repository.cs']; service=server[n+'Service.cs']; reader=server[n+'HttpRequestReader.cs']; models=server[n+'Models.cs']; requests=server[n+'Requests.cs']
    assert 'byte[] RowVersion' in models and 'string? ExpectedRowVersion' in requests and 'read.RowVersion()' in reader
    assert 'RowVersion' not in reader.split('public static Patch')[0] and '"rowVersion"' in reader.split('public static Patch')[1]
    order=['writes.LockAsync','writes.GetForUpdateAsync','current is null','command.ExpectedRowVersion','WriteRules.Patch','writes.PatchAsync']
    patch=service.split(f'public async Task<{n}Dto?> PatchAsync')[1]; assert [patch.index(x) for x in order]==sorted(patch.index(x) for x in order)
    assert 'ROW_VERSION_CONFLICT' in service and 'INSERTED.RowVersion' in repo and 'UPDLOCK' in repo
    assert f'dbo.[{e["tableName"]}]' in repo and 'WHERE Id=@Id' in repo
    assert 'RowVersion' not in values['write_columns'] and 'RowVersion' not in values['update_assignments']
    for ph,w,typ in pairs:
        assert '['+ph+']' in repo and w in reader
    for f,s in server.items():
        path=f'server/ptsOffice.Api/Modules/{e["tableName"]}/{f}';assert path.lower() not in base_paths|reference_paths;write(path,s)
    ddl=render('sql.table',{'table_name':e['tableName'],'definitions':',\n'.join('    '+x for x in ['Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY']+[f['sqlDefinition'] for f in fields]+['RowVersion ROWVERSION NOT NULL'])})
    assert all(f['sqlDefinition'] in ddl for f in fields);write('database/Review/Dec01StandardFixture/'+e['tableName']+'.sql',ddl)
    model_template=(pack/manifest['react.typescript-model']).read_text()
    for key2,fields2 in [('form_fields',[(w,'string | null' if typ=='string?' else 'string') for ph,w,typ in pairs]),('entity_fields',[('id','number'),('rowVersion','string')])]:
        model_template=re.sub(r'\{\{ for field in model\.'+key2+r' ~\}\}\n.*?\{\{ end ~\}\}\n', ''.join(f'  {w}: {typ};\n' for w,typ in fields2),model_template,flags=re.S)
    model_template=model_template.replace('{{ if model.has_row_version }}','').replace('{{ end }}','').replace('{{ model.module_name }}',n).replace('{{ model.create_request_type }}',n+'FormValues').replace('{{ model.defaults }}',', '.join(w+': '+('null' if typ=='string?' else "''") for ph,w,typ in pairs))
    assert '{{' not in model_template and 'rowVersion: string' in model_template
    modelpath=f'client/src/modules/standardfixture/{n.lower()}/model/{n}Model.ts';write(modelpath,model_template)
    # Strictly compile the actual expanded TypeScript model with required RowVersion negative test.
    ts=out/'oracle'/modelpath
    consumer=ts.parent/'model-contract.test.ts';consumer.write_text(f"import {{ empty{n}, type {n}PatchRequest }} from './{n}Model';\nconst initial = empty{n}();\nconst patch: {n}PatchRequest = {{ rowVersion: 'AQ==' }};\n// @ts-expect-error missing concurrency token\nconst invalid: {n}PatchRequest = {{ name: 'x' }};\nvoid [initial,patch,invalid];\n")
    subprocess.run(['tsc','--strict','--noEmit','--target','ES2022',str(consumer)],check=True)
    module_results.append({'module':n,'tableId':t,'gridId':g,'pageId':p,'offlineBackendTemplates':len(server),'modelTypecheck':'PASS','physicalSqlLiteralReview':'PASS','liveDatabase':'NOT EXECUTED'})
    print(f'PASS {n}: 10 literal C# templates, DDL, strict TypeScript model, no Department or retired Options references; seed token identities distinct.')
# Verify actual current Base contract, not old dispatcher allowlist.
wrapper=(base/'database/StoredProcedures/usp_Grid_Execute.sql').read_text(); loader=(base/'server/ptsOffice.Api/Modules/Grids/Data/GridMetadataLoader.cs').read_text(); reader=(base/'server/ptsOffice.Api/Infrastructure/Http/Validation/MasterDataJsonReader.cs').read_text()
assert "@Mode='Standard' AND @Route IS NULL" in wrapper and 'usp_Grid_ExecuteCore' in wrapper
assert 'IsStandardGridSource' in loader and 'IsProtectedRoot' in loader
assert 'internal string? RowVersion()' in reader and 'internal FieldChange<string?> Text' in reader
assert (base/'client/src/framework/pageFramework/toolbar/toolbarDefaults.ts').exists()
service=(root/'Server/Compatibility/Generation/Services/SimpleModuleProjectService.cs').read_text(); renderer=(root/'Server/Compatibility/Generation/Services/SimpleModulePackRenderer.cs').read_text(); registration=(root/'Server/Compatibility/Generation/Services/Dec01StandardModuleRegistration.cs').read_text()
assert 'bool dec01StandardReview = false' in service and 'if (dec01StandardReview)' in service and 'RowVersion ROWVERSION NOT NULL' in service
assert 'dec01.standard.' in renderer and 'if (!model.HasRowVersion)' in renderer and 'types.Where(t => t.Kind != "OptionsRequest")' in renderer
assert 'Explicit distinct committed-review identities' in service and 'e.ReviewIdentity!.PrimaryKeyColumnId' in service
assert 'reviewIdentity?.ListTabId' in renderer and 'reviewIdentity?.SectionLayoutId' in renderer
assert 'StringComparison.OrdinalIgnoreCase' in registration and 'ValidateCuratedFiles' in registration and 'ValidateRenderedPlan' in registration
(out/'Fixture_Identity_Layout_Review.json').write_text(json.dumps(fixture_layouts,indent=2)+'\n')
(out/'Independent_Artifact_Review.json').write_text(json.dumps(module_results,indent=2)+'\n')
print('PASS: current HRMS standard-grid/reader contract and source wiring. Native full-pack rendering, committed Designer, registration, Apply and SQL execution NOT executed.')
