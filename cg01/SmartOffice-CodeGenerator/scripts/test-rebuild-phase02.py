"""Offline contract probe. Manual tokens, not native C#/Scriban execution. Never writes the target."""
import json, re, tempfile, subprocess, shutil
from pathlib import Path
from reference_roots import reference_root
root=Path(__file__).resolve().parents[1]; server=root/'Server'; base=reference_root()
entries=re.findall(r'new\("([BR]\d{2})", "([^"\n]+)", "([^"\n]+)"\)',(server/'CodeGeneration/Engine/TemplateCatalog.cs').read_text())
entries=[e for e in entries if e[0] in {'B02','R03','R01','R04','R10','R11','R13','R14','B03','B04','B06'}]
assert {e[0] for e in entries}=={'B02','R03','R01','R04','R10','R11','R13','R14','B03','B04','B06'}
pattern=re.compile(r'{{\s*(\w+)\s*}}')
def tokens(entity,key,table,tab,concurrency):
    fields=[{'ColumnName':'name','TableId':table,'ColumnId':table*10+2,'PhysicalColumnName':'Name','ColumnHeader':'Name "quoted"','ControlType':'TXT','IsRequired':True,'Length':150}, {'ColumnName':'category','TableId':table,'ColumnId':table*10+3,'PhysicalColumnName':'Category','ColumnHeader':'Category','ControlType':'DRP','Options':[{'Value':'a','Label':'A'},'b'],'EmptyValue':None}]
    return dict(repository_policy_declaration='',schema_validation_source=entity.upper()+'_FORM_SCHEMA',schema_validation_import='',schema_validation_overrides='',schema_adapter_imports='',schema_adapter_export='',hook_adapter_import='',hook_adapter_binding='',detail_adapter_import='',detail_adapter_prop='',initial_values='',write_form_type=entity+"FormValues",entity_name=entity,entity_key=entity[0].lower()+entity[1:],entity_constant=entity.upper(),module_key=key,server_module_namespace=key[0].upper()+key[1:],parent_tab_id=str(tab),list_tab_id=str(tab+1),detail_tab_id=str(tab+2),form_fields='  name: string;\n  category: string | null;',entity_fields='  recordId: number;'+ ('\n  rowVersion: string;' if concurrency else ''),patch_concurrency=' & { rowVersion: string }' if concurrency else '',schema_fields='\n'.join('  '+json.dumps(f)+',' for f in fields),dto_properties='    public int RecordId { get; init; }\n    public string Name { get; init; } = string.Empty;',write_parameters='string Name, string? Category',request_properties='    [Required]\n    [StringLength(150)]\n    public string? Name { get; init; }',patch_parameters='    FieldChange<string?> Name,\n    FieldChange<string?> Category,\n',concurrency_parameter='    string? ExpectedRowVersion,\n' if concurrency else '')
def render(text,t): return pattern.sub(lambda m:t[m[1]],text)
# All Department output paths must be actual source files in the embedded reference.
dep=tokens('Department','departments',8380,1100,True)
paths=[render(e[2],dep) for e in entries]
assert len(set(paths))==11 and all((base/p).is_file() for p in paths),[p for p in paths if not (base/p).is_file()]
print('PASS all 11 Department catalog paths exist in embedded AR02; no generated-content claim')
# Extract actual public types from AR02. Stub only dependencies which are not available in this environment.
actual_api=(base/'client/src/framework/data/api/crudApi.ts').read_text()
crud_types=actual_api[actual_api.index('export interface CrudService'):actual_api.index('export function createCrudApi')]
actual_schema=(base/'client/packages/my-bs-controls/src/forms/SchemaFormDef.ts').read_text()
actual_schema='\n'.join(l for l in actual_schema.splitlines() if not l.startswith('import '))
control_source=(base/'client/packages/my-bs-controls/src/components/controls/shared/BsControlType.ts').read_text()
control_type=control_source[control_source.index('export type BsFieldControlType'):control_source.index('export type BsControlType =')]
value_source=(base/'client/packages/my-bs-controls/src/components/controls/shared/temporalFormatting.ts').read_text()
value_type=value_source[value_source.index('export type ValueKind'):value_source.index('export type NumericAlignment')]
with tempfile.TemporaryDirectory(prefix='cg-phase02-contract-') as temp:
    dest=Path(temp)
    def put(path,content):
        p=dest/path;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(content);return p
    put('client/src/framework/data/api/crudApi.ts','export interface RequestOptions { signal?: AbortSignal; headers?: Record<string,string> }\n'+crud_types+ '\nexport declare function createCrudApi<TEntity,TId extends string|number,TCreate,TUpdate>(resource:string,updateMethod?:"PATCH"|"PUT"):CrudService<TEntity,TId,TCreate,TUpdate>;')
    put('client/src/framework/registry/moduleTypes.ts','interface ModuleDataEnvironment { store: { dispatch(action: unknown): { unwrap(): Promise<unknown>; unsubscribe(): void } } }\n'+(base/'client/src/framework/registry/moduleTypes.ts').read_text().split('export interface ModuleRecordAdapter {',1)[1].split('\n}',1)[0].join(['export interface ModuleRecordAdapter {','\n}']))
    put('schema-contract.ts','type BsKeyboardOptions=unknown; type BsAutoComplete=unknown; type ValueFormat=unknown;\n'+control_type+'\n'+value_type+'\n'+actual_schema+'\nexport declare function schemaToFieldDefinitions<T extends object>(schema: readonly SchemaFormFieldInput<T>[]): unknown;')
    # R12 intentionally not implemented. Temporary declaration just checks R13's integration shape.
    for entity,key,table,tab,rv in [('RebuildAlpha','rebuildalpha',9510,13100,False),('RebuildBeta','rebuildbeta',9520,13200,True)]:
        t=tokens(entity,key,table,tab,rv); rendered={}
        for tid,rel,path in entries:
            p=render(path,t); content=render((server/'Templates/StandardCrud'/rel).read_text(),t)
            assert not pattern.search(content) and not pattern.search(p)
            assert 'Department' not in content and 'departments' not in p
            rendered[tid]=content
            put(p,content)
        assert f"('/{key}')" in rendered['R10']
        assert str(tab+1) in rendered['R01'] and str(table*10+2) in rendered['R04']
        assert ('ExpectedRowVersion' in rendered['B03'])==rv and ('& { rowVersion: string }' in rendered['R03'])==rv
        assert 'IWriteSession' not in rendered['B04'] and 'GetAsync' in rendered['B06'] and f'Patch{entity}Command' in rendered['B06']
        ek=t['entity_key'];put(f'client/src/modules/{key}/data/{ek}.queries.ts',f'export declare const {ek}Api: {{ endpoints: {{ get{entity}: {{ initiate(id: number, options: {{ subscribe: boolean }}): unknown }} }} }};')
    put('tsconfig.json',json.dumps({'compilerOptions':{'strict':True,'noEmit':True,'target':'ES2022','module':'ESNext','moduleResolution':'bundler','baseUrl':'.','paths':{'my-bs-controls/forms':['schema-contract.ts']}},'include':['client/**/*.ts','schema-contract.ts']}))
    subprocess.run(['tsc','--project',str(dest/'tsconfig.json')],check=True)
print('PASS 11 template shapes for two synthetic modules; strict TypeScript with actual extracted schema/API types and test-only dependency declarations; manual tokens only')
