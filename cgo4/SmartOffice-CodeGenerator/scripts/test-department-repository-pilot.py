"""Department-only offline replay of the active B01-B09 templates.
No C#/Scriban or SQL Server execution. Strict fixture scope; no target changes.
Run the native --department-pilot harness separately for authoritative rendering.
"""
import difflib, hashlib, json, re, shutil, sys
from pathlib import Path
root = Path(__file__).resolve().parents[1]
server = root/'Server'
ref = root.parent/'BootstrapSource'
out = Path(sys.argv[1]).resolve()
assert out.is_dir(), 'Run test-department-react-pilot.py first in a disposable evidence directory'
q = lambda s: json.dumps(s, ensure_ascii=True)
pat = re.compile(r'{{\s*(\w+)\s*}}')
render = lambda text,t: pat.sub(lambda m:t[m[1]], text).rstrip()+'\n'
entries = re.findall(r'new\("(B\d{2})", "([^"\n]+)", "([^"\n]+)"\)',(server/'CodeGeneration/Engine/TemplateCatalog.cs').read_text())
assert len(entries)==9 and {tid for tid,_,_ in entries}=={f'B{i:02}' for i in range(1,10)}
source=(server/'CodeGeneration/TokenBuilders/RepositoryServiceTokenBuilder.cs').read_text()
for n in ['SqlLiteral($"SELECT\\n    {projection}\\nFROM {table}\\nWHERE {where}", 12)', 'SqlLiteral($"SELECT\\n    {projection}\\nFROM {table} WITH (UPDLOCK)\\nWHERE {where}", 8)', 'SqlLiteral(insert, 12)', 'SqlLiteral(update, 12)', 'SqlLiteral($"DELETE FROM {table}\\nWHERE {where}", 12)', 'model.Fields.Select(f => Projection(f, "INSERTED."))', 'SqlIsRowVersion == true','parentSql','referenceSql','uniqueSql','SqlLiteral(query, 8)']:
    assert n in source,n
assert 'AutoIndent = false' in (server/'CodeGeneration/Engine/ScribanRenderer.cs').read_text()
assert 'tokens.Add("write_parameters", string.Join(", ", writeFields.Select' in (server/'CodeGeneration/TokenBuilders/BackendTokenBuilder.cs').read_text()
assert 'MasterDataScalarRules.Validate(request, nameof(Create{model.EntityName}Request.{f.PropertyName})' in (server/'CodeGeneration/TokenBuilders/BackendInputTokenBuilder.cs').read_text()
assert 'command.{f.PropertyName}.IsSpecified ? command.{f.PropertyName}.Value : current.{f.PropertyName}' in (server/'CodeGeneration/TokenBuilders/BackendInputTokenBuilder.cs').read_text()

def raw(sql, declaration_indent):
    # Replay of SqlLiteral (fixture SQL has no unexpected control characters).
    assert not any(ord(c)<32 and c!='\n' for c in sql)
    delimiter='"'*max(3,max((len(m.group()) for m in re.finditer(r'"+',sql)),default=0)+1)
    indent=' '*(declaration_indent+4)
    return delimiter+'\n'+indent+sql.replace('\n','\n'+indent)+'\n'+indent+delimiter

def replay(snapshot):
    table=snapshot['Table'];doc=snapshot['Layout']['Document'];page=doc['AppPages'][0]
    cols=sorted(snapshot['Layout']['Columns'],key=lambda c:c['ColumnId']); selected={m['ColumnID'] for m in doc['AppLayoutMappings'] if m['LayoutType']=='Control'}
    fields=[c for c in cols if c['ColumnId'] in selected and not c.get('IsHidden') and not c.get('IsReadOnly') and not c.get('IsDisabled') and c.get('IncludedInForm') is not False]
    assert table['TableName']=='Department' and table['PrimaryKeyColumnId']==83801 and len(cols)==8 and len(fields)==5
    assert set(c['ColumnName'] for c in fields)=={'Name','Code','CityName','IsActive','Category'}
    assert all(c['SqlDataType'] in ('nvarchar','bit','int','datetime2','rowversion') and c['SqlIsIdentity'] is not None and c['SqlIsNullable'] is not None and c['SqlIsRowVersion'] is not None for c in cols)
    policies={c['ColumnId']:json.loads(c.get('ValidationSettingsJson') or '{}').get('WritePolicy',{}) for c in cols}
    assert all(p in ({},{'Normalize':'trim'}) for p in policies.values()),'Unsupported policy in Department replay'
    assert all(not c.get('SourceKey') and not c.get('ChoiceGroupId') for c in fields)
    prop=lambda c:c['ColumnName']; wire=lambda c:c.get('FieldName') or prop(c)[0].lower()+prop(c)[1:]
    cs=lambda c:('byte[]' if c['SqlIsRowVersion'] else {'text':'string','integer':'int','boolean':'bool','datetime':'string'}[c['DataType']])+('?' if c['SqlIsNullable'] else '')
    nt=lambda c:cs(c).rstrip('?')+'?'
    var=lambda c:'field'+str(c['ColumnId']); param=lambda c:'v'+str(c['ColumnId']); bracket=lambda n:'['+n.replace(']',']]')+']'
    pk=next(c for c in cols if c['ColumnId']==table['PrimaryKeyColumnId']);version=next(c for c in cols if c['SqlIsRowVersion'])
    tab='[dbo].'+bracket(table['TableName']);where=bracket(prop(pk))+'=@KeyValue'
    def projection(c,prefix=''):
        name=prefix+bracket(prop(c))
        return f'CONVERT(nvarchar(48), {name}, 126) AS {bracket(prop(c))}' if c['DataType'] in ('date','time','datetime') else name
    p=',\n    '.join(projection(c) for c in cols);o=',\n    '.join(projection(c,'INSERTED.') for c in cols)
    ins=f'INSERT {tab} ('+', '.join(bracket(prop(c)) for c in fields)+')\nOUTPUT\n    '+o+'\nVALUES ('+', '.join('@'+param(c) for c in fields)+')'
    upd=f'UPDATE {tab}\nSET\n    '+',\n    '.join(bracket(prop(c))+'=@'+param(c) for c in fields)+'\nOUTPUT\n    '+o+'\nWHERE '+where
    queries={'select':f'SELECT\n    {p}\nFROM {tab}\nWHERE {where}','select_locked':f'SELECT\n    {p}\nFROM {tab} WITH (UPDLOCK)\nWHERE {where}','insert':ins,'update':upd,'delete':f'DELETE FROM {tab}\nWHERE {where}'}
    t={'entity_name':table['TableName'],'entity_key':'department','module_key':page['PageKey'],'server_module_namespace':'Departments','primary_key_property':prop(pk)}
    for key,val in queries.items():t['repository_'+key]=raw(val,8 if key=='select_locked' else 12)
    t.update(repository_choice_dependency='',repository_audit_dependency='',repository_write_guard='',repository_audit_actor_guard='',repository_policy_declaration='',repository_policy_implementation='',repository_parameters=''.join(', '+param(c)+' = values.'+prop(c) for c in fields),service_create_policy='',service_patch_policy='',service_concurrency_check=f'                if (current.{prop(version)} is null || command.ExpectedRowVersion != Convert.ToBase64String(current.{prop(version)}))\n                    throw new ApplicationFailure(ApplicationFailureKind.Conflict, "The record changed. Reload it before saving.", code: "ROW_VERSION_CONFLICT");')
    dto=[];requests=[];reader=[];defaults=[];create=[];merge=[];checks=[];values=[]
    for c in cols:
        dto.extend(['    [JsonPropertyName('+q(wire(c))+')]','    public '+cs(c)+' '+prop(c)+' { get; init; }'+(' = string.Empty;' if cs(c)=='string' else ' = [];' if cs(c)=='byte[]' else '')])
    for c in fields:
        requests.append('    [JsonPropertyName('+q(wire(c))+')]')
        if c.get('IsRequired') is True:requests.append('    [Required]')
        elif not c['SqlIsNullable']:requests.append('    [Required(AllowEmptyStrings = true)]')
        if c['DataType']=='text' and c.get('Length'):requests.append(f'    [StringLength({c["Length"]})]')
        requests.append('    public '+nt(c)+' '+prop(c)+' { get; init; }')
        reader.append(f'        var {var(c)} = ReadValue<{nt(c)}>(input, {q(wire(c))}, {str(c["SqlIsNullable"]).lower()}, errors);')
        if c.get('SqlDefaultExpression') is not None:
            assert c['DataType']=='boolean' and c['SqlDefaultExpression']=='1'
            defaults.append(f'        if (!{var(c)}.IsSpecified) {var(c)} = FieldChange<{nt(c)}>.Set(({nt(c)})(true));')
        create.append(f'            {prop(c)} = {var(c)}.Value,')
        merge.append(f'            {prop(c)} = command.{prop(c)}.IsSpecified ? command.{prop(c)}.Value : current.{prop(c)},')
        value='request.'+prop(c)
        checks.append(f'        MasterDataScalarRules.Validate(request, nameof(CreateDepartmentRequest.{prop(c)}), {q(wire(c))});')
        if not c['SqlIsNullable']:checks.append(f'        if ({value} is null) MasterDataScalarRules.Fail({q(wire(c))}, "A value is required; SQL nullability must be explicitly registered to allow null.");')
        if c.get('OptionsJson'):
            allowed=', '.join(q(item['Value']) for item in json.loads(c['OptionsJson']))
            checks.append(f'        if ({value} is {{ }} option{c["ColumnId"]} && !new string[] {{ {allowed} }}.Contains(option{c["ColumnId"]})) MasterDataScalarRules.Fail({q(wire(c))}, "Choose a valid option.");')
        values.append(value if cs(c).endswith('?') else value+'!' if cs(c)=='string' else value+'.Value')
    t.update(dto_properties='\n'.join(dto),request_properties='\n'.join(requests),write_parameters=', '.join(cs(c)+' '+prop(c) for c in fields),patch_parameters=''.join('    FieldChange<'+nt(c)+'> '+prop(c)+',\n' for c in fields),concurrency_parameter='    string? ExpectedRowVersion,\n',input_fields=', '.join(q(wire(c)) for c in fields),patch_input_fields=', '.join(q(wire(c)) for c in fields+[version]),input_reader_fields='\n'.join(reader),input_create_defaults='\n'.join(defaults),input_create_request='\n'.join(create),input_patch_merge='\n'.join(merge),input_patch_values=''.join('            '+var(c)+',\n' for c in fields),input_version_argument='            ReadVersion(input, '+q(wire(version))+'),\n',input_normalization='        request = new CreateDepartmentRequest\n        {\n'+''.join('            '+prop(c)+' = request.'+prop(c)+('?.Trim()' if policies[c['ColumnId']].get('Normalize')=='trim' else '')+',\n' for c in fields)+'        };',input_validation='\n'.join(checks),input_write_values=', '.join(values),input_exact_reader='',input_array_reader='',input_patch_validation_context='',input_validate_context='',input_array_rules='')
    files={tid:(render(path,t).strip(),render((server/'Templates/StandardCrud'/tpl).read_text(),t)) for tid,tpl,path in entries}
    # Independent compact SQL oracle from the pre-change fixture rules (not the new formatter).
    oldprojection=', '.join(projection(c) for c in cols);oldoutput=', '.join(projection(c,'INSERTED.') for c in cols)
    old={'select':f'SELECT {oldprojection} FROM {tab} WHERE {where}','select_locked':f'SELECT {oldprojection} FROM {tab} WITH (UPDLOCK) WHERE {where}','insert':f'INSERT {tab} ('+', '.join(bracket(prop(c)) for c in fields)+f') OUTPUT {oldoutput} VALUES ('+', '.join('@'+param(c) for c in fields)+')','update':f'UPDATE {tab} SET '+', '.join(bracket(prop(c))+'=@'+param(c) for c in fields)+f' OUTPUT {oldoutput} WHERE {where}','delete':f'DELETE FROM {tab} WHERE {where}'}
    assert {k:re.sub(r'\s+',' ',v) for k,v in queries.items()}==old
    repo=files['B05'][1];decoded=[]
    for m in re.finditer(r'const string (sql|insertSql|updateSql) = ("{3,})\n(.*?)\n( +)\2;',repo,re.S):
        name,_,body,indent=m.groups();assert all(l.startswith(indent) for l in body.splitlines());decoded.append((name,'\n'.join(l[len(indent):] for l in body.splitlines())))
    assert decoded==[('sql',queries['select']),('sql',queries['select_locked']),('sql',queries['delete']),('insertSql',queries['insert']),('updateSql',queries['update'])]
    assert repo.count('=> Save(')==2 and 'Save(null, values, ct)' in repo and 'Save(id, values, ct)' in repo and repo.count('private async Task<DepartmentDto> Save(')==1
    assert 'var sql = id.HasValue ? updateSql : insertSql;' in repo and repo.count('QuerySingleAsync<DepartmentDto>(sql, args, ct)')==1
    assert repo.count('db.EnsureTransaction(masterData: true);')==2 and repo.count('RequireWriteReady();')==2
    # Ensure every write parameter binds exactly once, and technical fields are not input parameters.
    args=dict(re.findall(r'(v\d+) = values\.(\w+)',repo));assert args=={param(c):prop(c) for c in fields}
    assert set(re.findall(r'@v\d+',ins))==set(re.findall(r'@v\d+',upd))=={'@'+a for a in args}
    assert all('['+x+']' in queries['select'] and 'INSERTED.['+x+']' in ins and 'INSERTED.['+x+']' in upd for x in ['Id','RowVersion','CreatedUtc'])
    svc=files['B07'][1];assert svc.index('repository.GetForUpdateAsync')<svc.index('ROW_VERSION_CONFLICT')<svc.index('WriteRules.Patch')<svc.index('repository.PatchAsync')
    assert 'executor.ExecuteMasterDataAsync' in svc and 'repository.CreateAsync(values, token)' in svc
    assert 'string? ExpectedRowVersion' in files['B03'][1] and 'ReadVersion(input, "rowVersion")' in files['B09'][1] and 'FieldChange<bool?>' in files['B03'][1]
    assert 'command.IsActive.IsSpecified ? command.IsActive.Value : current.IsActive' in files['B08'][1]
    assert all(x in files['B08'][1] for x in ['operations','support','management','request.IsActive.Value'])
    return files,queries,old

alloutputs={}
for name in ('A-original','B-two-sections'):
    snapshot=json.loads((out/name/'metadata.json').read_text());files,queries,old=replay(snapshot);alloutputs[name]=files
    for tid,(rel,content) in files.items():
        assert (ref/rel).is_file() and not pat.search(content),tid
        dest=out/name/rel;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_text(content)
    (out/name/'sql-operations.json').write_text(json.dumps({'controlledReplay':True,'operations':queries,'beforeCompactSql':old},indent=2)+'\n')
    # Existing C01 compatibility candidate: preserve source, label original arguments by the original record declaration.
    sourcepath='server/ptsOffice.Api/Modules/Departments/Services/DepartmentWriteParser.cs'
    parser=(ref/sourcepath).read_text();model=(ref/'server/ptsOffice.Api/Modules/Departments/Models/DepartmentModels.cs').read_text()
    names=re.search(r'record DepartmentWrite\(([^)]+)\)',model).group(1).split(', ');names=[s.split()[-1] for s in names]
    call=re.search(r'new DepartmentWrite\(\n(.*?)\);',parser,re.S);lines=call.group(1).splitlines();assert len(names)==len(lines)==5
    assert all(line.strip().startswith('JsonWriteParsing.') for line in lines)
    migrated=parser[:call.start(1)]+'\n'.join(re.sub(r'^(\s*)',lambda m:m[1]+field+': ',line,count=1) for field,line in zip(names,lines))+parser[call.end(1):]
    assert all(field+': JsonWriteParsing.' in migrated for field in names)
    (out/name/sourcepath).write_text(migrated)
    # Real target relative paths for the 14 React outputs and 2 preserved popups.
    destination=out/name/'client/src/modules/departments';shutil.copytree(out/name/'modules/departments',destination,dirs_exist_ok=True)
    print(f'PASS {name}: 9 backend templates, 5 decoded SQL statements match pre-change compact SQL; shared Save/guards/parameters; C01 candidate; React layout artifacts')
assert alloutputs['A-original']==alloutputs['B-two-sections'],'Layout change altered backend'
(out/'REFERENCE-to-A-backend.diff').write_text(''.join(''.join(difflib.unified_diff((ref/rel).read_text().splitlines(True),code.splitlines(True),fromfile='Reference/'+rel,tofile='A/'+rel)) for rel,code in alloutputs['A-original'].values()))
print('PASS all 9 backend artifacts are identical between both layouts; generated source is a controlled replay, not native compiler output')
