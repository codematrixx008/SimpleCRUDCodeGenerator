"""Manual-token offline probes. Not native Scriban or full target build."""
import json, re, tempfile, subprocess, shutil
from pathlib import Path
from reference_roots import reference_root
root=Path(__file__).resolve().parents[1]; server=root/'Server'; base=reference_root()
entries=re.findall(r'new\("([BR]\d{2})", "([^"\n]+)", "([^"\n]+)"\)',(server/'CodeGeneration/Engine/TemplateCatalog.cs').read_text())
assert len(entries)==23 and len({e[0] for e in entries})==23
assert {'B05','B07'} <= {e[0] for e in entries}
assert (server/'Templates/StandardCrud/Backend/Repository.sbn').exists() and (server/'Templates/StandardCrud/Backend/Service.sbn').exists()
# Reuse only fixture token definitions from the basic probe (without its execution).
s=(root/'scripts/test-rebuild-phase02.py').read_text(); ns={'json':json};exec(s[s.index('def tokens('):s.index('def render(')],ns)
pattern=re.compile(r'{{\s*(\w+)\s*}}')
def render(text,t):
 assert '{{' not in pattern.sub('',text), 'Unescaped Scriban delimiter'
 return pattern.sub(lambda m:t[m[1]],text)
def context(entity,key,table,tab,grid):
 t=ns['tokens'](entity,key,table,tab,True)
 # This historical synthetic shape has scalar fields only, no pattern/normalization,
 # owner/related placement, array/exact reader, or reference policy. Explicitly
 # supply the empty values the current production builders emit for those cases.
 t.update(schema_validation_import='',schema_validation_overrides='',
          detail_parent_parameter='',detail_related_parameter='',detail_related_type='',detail_saved_parent_prop='',
          input_normalization='',input_exact_reader='',input_array_reader='',input_array_rules='',
          input_patch_validation_context='',input_validate_context='',repository_choice_dependency='',repository_audit_dependency='',repository_audit_actor_guard='',
          repository_policy_declaration='',repository_policy_implementation='',service_create_policy='',service_patch_policy='')
 t.update(grid_id=str(grid),grid_key=entity[0].lower()+entity[1:]+"List",grid_search_columns=str(table*10+2),page_title_json=json.dumps('Title "quoted"'),module_title_json=json.dumps('Record Title'),page_label_key_json=json.dumps('PageLabel'),primary_key_wire='recordId',primary_key_property='RecordId',deleted_message_json=json.dumps('{{count}} record(s) deleted.'),partial_delete_message_json=json.dumps('{{done}} deleted; {{remaining}} not deleted. {{message}}'))
 t.update(detail_record_source='{ ...record, recordVersion: record.rowVersion }',hook_sections='    { id: "main", fields: '+entity.upper()+'_FORM_FIELDS }',hook_field_projection='    name: record.name, category: record.category',hook_merge_projection=', name: values.name, category: values.category',hook_create_projection='    ...(values.name !== undefined ? { name: values.name } : {}), ...(values.category !== undefined ? { category: values.category } : {})',hook_patch_projection='    ...(!Object.is(record.name, next.name) ? { name: next.name } : {}), ...(!Object.is(record.category, next.category) ? { category: next.category } : {})',hook_header_value='query.data?.name',hook_revision_guard='        const revision = context.expectedVersion; if (!revision) throw new Error("Missing revision");',hook_commit_context=', context: { recordKey: string; expectedVersion?: string }',hook_patch_request='{ ...changes, rowVersion: revision }',hook_revision_result=', revision: saved.rowVersion')
 t.update(write_form_type=entity+'FormValues',detail_form_imports="import { BsFieldScope, BsPageColumns, BsPageColumn, BsSectionForm, BsInputControl, useBsMessages } from 'my-bs-controls';",detail_form_scope='cg-'+key+'-1',detail_form_wrapper_open='<div className="cg-'+key+'-1">',detail_form_wrapper_close='</div>',detail_form_styles='<style>{'+json.dumps('.test { grid-template-columns: repeat(8, minmax(0, 1fr)); }')+'}</style>',detail_form_sections='<BsPageColumn><BsSectionForm title="Test"><BsInputControl fieldName="name" disabled={disabled} /></BsSectionForm></BsPageColumn>')
 t.update(input_fields='"name", "category"',patch_input_fields='"name", "category", "rowVersion"',input_reader_fields='        var field1 = ReadValue<string?>(input, "name", false, errors);\n        var field2 = ReadValue<string?>(input, "category", true, errors);',input_create_defaults='',input_create_request='            Name = field1.Value,\n            Category = field2.Value,',input_patch_merge='            Name = command.Name.IsSpecified ? command.Name.Value : current.Name,\n            Category = command.Category.IsSpecified ? command.Category.Value : current.Category,',input_patch_values='            field1, field2,\n',input_version_argument='            ReadVersion(input, "rowVersion"),\n',input_validation='        MasterDataScalarRules.Validate(request, "Name", "name");',input_write_values='request.Name!, request.Category')
 t.update(repository_write_guard='',repository_select='"SELECT [RecordId], [Name] FROM [dbo].['+entity+'] WHERE [RecordId]=@KeyValue"',repository_select_locked='"SELECT [RecordId] FROM [dbo].['+entity+'] WITH (UPDLOCK) WHERE [RecordId]=@KeyValue"',repository_insert='"INSERT [dbo].['+entity+'] ([Name]) OUTPUT INSERTED.[RecordId] VALUES (@v1)"',repository_update='"UPDATE [dbo].['+entity+'] SET [Name]=@v1 OUTPUT INSERTED.[RecordId] WHERE [RecordId]=@KeyValue"',repository_delete='"DELETE FROM [dbo].['+entity+'] WHERE [RecordId]=@KeyValue"',repository_parameters=', v1 = values.Name',service_concurrency_check='        if (command.ExpectedRowVersion != Convert.ToBase64String(current.RowVersion)) throw new ApplicationFailure(ApplicationFailureKind.Conflict, "Stale version", code: "ROW_VERSION_CONFLICT");')
 return t
paths=[render(e[2],context('Department','departments',8380,1100,1011)) for e in entries]
assert len(set(paths))==23 and all((base/p).is_file() for p in paths)
print('PASS 23 unique paths in embedded AR02 Department reference; B05/B07 included')
with tempfile.TemporaryDirectory() as tmp:
 dest=Path(tmp)
 for entity,key,table,tab,grid in [('RebuildAlpha','rebuildalpha',9510,13100,1501),('RebuildBeta','rebuildbeta',9520,13200,1502)]:
  t=context(entity,key,table,tab,grid); files={}
  for tid,template,path in entries:
   code=render((server/'Templates/StandardCrud'/template).read_text(),t); rel=render(path,t)
   assert 'Department' not in code and 'departments' not in rel
   p=dest/rel;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(code);files[tid]=code
  assert 'gridId={ APPLICATION_GRID_IDS.'+t['grid_key']+' }' in files['R06'] and 'gridId: APPLICATION_GRID_IDS.'+t['grid_key'] in files['R02']
  assert f'searchFields: [{table*10+2}]' in files['R02'] and ('String(APPLICATION_GRID_IDS.'+t['grid_key']+')') in files['R12']
  assert 'detail.data.recordId' in files['R07'] and 'saved.RecordId' in files['B01']
  assert '"{{count}} record(s) deleted."' in files['R08']
  assert f'api/{key}' in files['B01'] and f'get{entity}' in files['R12']
  assert f'{entity}HttpRequestReader' in files['B01'] # B09 generated in current catalog
  assert f'useDelete{entity}Mutation' in files['R08'] and f'useDelete{entity}Mutation' in files['R12']
 ts_path=Path(shutil.which('tsc')).resolve().parent.parent/'lib/typescript.js'
 subprocess.run(['node','-e', r"""const ts=require(process.argv[1]), fs=require('fs'),path=require('path');let n=0;function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())walk(p);else if(/\.tsx?$/.test(p)){const r=ts.transpileModule(fs.readFileSync(p,'utf8'),{fileName:p,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext},reportDiagnostics:true}); const errors=r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error); if(errors.length)throw new Error(p+' '+errors.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')).join('; '));n++;}}}walk(process.argv[2]);console.log('PASS '+n+' generated TS/TSX syntax probes (manual tokens)');""",str(ts_path),str(dest)],check=True)
print('PASS two synthetic module token/metadata shapes, non-Id PK, GridId/search IDs, i18n literal braces, query/controller routes; native rendering/semantic target build pending')
