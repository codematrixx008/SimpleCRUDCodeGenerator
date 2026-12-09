#!/usr/bin/env python3
"""Independent literal-template oracle for the nine additional reviewed React outputs.
Native C# and Scriban are not executed here. No writes into Base or Reference.
"""
import csv, hashlib, json, posixpath, re, zipfile, difflib
from pathlib import Path
root=Path(__file__).resolve().parents[1]
pack=root/'Server/Templates/SmartOffice'
reference=root/'baseline/dec01/SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip'
base=pack/'Skeleton/HRMS-Dec01/files'
out=root/'docs/v2/evidence/p05-react'
out.mkdir(parents=True,exist_ok=True)
manifest={a['templateKey']:a['template'] for a in json.loads((pack/'manifest.json').read_text())['artifacts']}
entries=[a for a in json.loads((pack/'Configuration/module-artifacts.json').read_text())['artifacts'] if a['moduleId']=='departments' and not a['server'] and a['artifactType'] not in ('Lookup','LookupPopup')]
reg=next(r for r in json.loads((pack/'react-list-targets.json').read_text()) if r['moduleKey']=='departments')
model=next(r for r in json.loads((pack/'typescript-model-targets.json').read_text()) if r['tableId']==reg['tableId'])
assert len(entries)==9
assert hashlib.sha256(reference.read_bytes()).hexdigest()=='fcaa39ff24e58cfd5384a7c487718f9e1aabdd42332ac491c23ccac9a8ea6617'
name=reg['moduleName']; lower=name[0].lower()+name[1:]; ids=reg['idsExport']; style=reg['templateStyle']; key=reg['moduleKey']
assert style['expandedFormatting'] and not style.get('exportOptionsLoader',False) and model['hasRowVersion']
values=dict(module_name=name,module_lower=lower,module_key=key,title=reg['title'],grid_key=reg['gridKey'],ids_export=ids,fields_export=name.upper()+'_FORM_FIELDS',search_column_id=str(style['searchColumnId']),row_id_column_id=str(reg['rowIdColumnId']),fields_adapter_import='',field_adapter_binding='',api_imports='createCrudApi',options_loader='',patch_mutation_types=f'<\n      {name}Entity,\n      {{ id: number; changes: {name}PatchRequest }}\n    >',detail_model_import=f'{{\n  empty{name},\n  type {name}Entity,\n  type {name}FormValues,\n}}',field_projection='\n'.join(f"    {f['fieldName']}: record.{f['fieldName']}," for f in model['formFields']),back_to_list=f'onClick: () =>\n        void navigateWithinWorkspace({ids}.{lower}, {ids}.{lower}List),',row_version_suffix=', rowVersion: record.rowVersion',ids_declaration=f'export const {ids} = {{\n  {lower}: {reg["pageId"]},\n  {lower}List: {reg["listTabId"]},\n  {lower}Detail: {reg["detailTabId"]},\n}} as const;',toolbar_defaults_import='',list_toolbar_actions='',detail_toolbar_actions='')
values.update(title_literal="'" + values['title'] + "'", record_key='id', section_binding=f"[{{ id: '{lower}-detail', fields: {name.upper()}_FORM_FIELDS }}]", header_value='query.data?.name', patch_projection=f'...{lower}Binding.getFields(next)', create_projection='values', create_session_type=f'{name}FormValues', edit_context_parameter='', edit_revision_guard='', edit_revision_result='')
normalize=lambda text:text.replace('\r\n','\n').rstrip()+'\n'
def relative(source,dest):
    r=re.sub(r'\.tsx?$','',posixpath.relpath(dest,posixpath.dirname(source)))
    return r if r.startswith('../') else './'+r
rows=[]
with zipfile.ZipFile(reference) as z, zipfile.ZipFile(root/'baseline/SmartOffice_Latest_20261130.zip') as old:
    for a in entries:
        p=a['relativePath']; v=values.copy(); v.update({'imports.'+k:relative(p,d) for k,d in a['imports'].items()})
        template=(pack/manifest[a['templateKey']]).read_text()
        render=lambda:normalize(re.sub(r'\{\{\s*model\.([\w.]+)\s*\}\}',lambda m:v[m[1]],template))
        legacy=render(); old_text=old.read('BTS_Office_Employee/'+p).decode('utf-8-sig')
        assert hashlib.sha256(old_text.encode()).hexdigest()==a['baselineHash']
        if a['artifactType']=='Module':
            assert legacy==normalize(old_text),'Legacy module parity'
            toolbar='client/src/framework/pageFramework/toolbar/toolbarDefaults.ts'
            assert (base/toolbar).is_file()
            v.update(toolbar_defaults_import=f"import {{ crudListToolbarActions, crudDetailToolbarActions }} from '{relative(p,toolbar)}';\n",list_toolbar_actions='      toolbarActionIds: crudListToolbarActions,\n',detail_toolbar_actions='      toolbarActionIds: crudDetailToolbarActions,\n')
        actual=render(); expected=normalize(z.read('BTS_Office_Employee/'+p).decode('utf-8-sig'))
        if a['artifactType']=='ListHook':
            # Previously implemented race prevention: lock before awaiting confirmation. Keep it instead of reproducing reference race.
            assert actual!=expected and actual.index('deleting.current = true;')<actual.index('await confirmApp(')
            assert expected.index('deleting.current = true;')>expected.index('await confirmApp(')
            (out/'ListHook_Intentional_Delta.diff').write_text(''.join(difflib.unified_diff(expected.splitlines(True),actual.splitlines(True),fromfile='Dec01 reference',tofile='Generated oracle')))
            disposition='Existing confirmation race guard preserved; mocked behavior test required'
        else:
            assert actual==expected,p
            disposition='Exact normalized text match'
        target=out/'oracle'/p;target.parent.mkdir(parents=True,exist_ok=True);target.write_text(actual)
        rows.append(dict(ArtifactType=a['artifactType'],RelativePath=p,ReferenceSHA256=hashlib.sha256(expected.encode()).hexdigest(),OracleSHA256=hashlib.sha256(actual.encode()).hexdigest(),Disposition=disposition))
        print(a['artifactType'],disposition)
    # Protected popup inventory and reference-only ownership. No generation or source-copy authorization inferred.
    for p in ['client/src/modules/departments/popups/DepartmentSearchPopup.tsx','client/src/modules/departments/popups/DepartmentManagePopup.tsx']:
        text=z.read('BTS_Office_Employee/'+p)
        rows.append(dict(ArtifactType='ProtectedPopup',RelativePath=p,ReferenceSHA256=hashlib.sha256(text).hexdigest(),OracleSHA256='',Disposition='Retained Base search' if (base/p).exists() else 'Management popup restoration and ownership pending'))
with (out/'React_Artifact_Review.csv').open('w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
print('PASS: eight exact normalized template matches, one intentional pre-existing ListHook race guard; two protected popup paths inventoried.')
