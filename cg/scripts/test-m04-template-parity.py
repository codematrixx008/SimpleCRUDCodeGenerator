"""Current reviewed pack literal expansion; not native Scriban execution."""
from pathlib import Path
import hashlib, json, posixpath, re, zipfile
root = Path(__file__).resolve().parents[1]
pack = root/'Server/Templates/SmartOffice'
manifest = {a['templateKey']: a['template'] for a in json.loads((pack/'manifest.json').read_text())['artifacts']}
entries = json.loads((pack/'Configuration/module-artifacts.json').read_text())['artifacts']
registrations = {r['moduleKey']: r for r in json.loads((pack/'react-list-targets.json').read_text())}
models = {r['tableId']: r for r in json.loads((pack/'typescript-model-targets.json').read_text())}
with zipfile.ZipFile(root/'baseline/SmartOffice_Latest_20261130.zip') as archive:
    for a in entries:
        target = registrations[a['moduleId']]
        name = target['moduleName']
        values = {'namespace':'ptsOffice.Api','module_name':name,'module_lower':name[0].lower()+name[1:],
                  'server_module_namespace':target['serverModuleNamespace'], 'limits.code':'30','limits.name':'150',
                  'limits.cityName':'150','limits.isoCode':'2','limits.category':'150'}
        style = target['templateStyle']
        model = models[target['tableId']]
        lower, ids, key = values['module_lower'], target['idsExport'], target['moduleKey']
        expanded = style.get('expandedFormatting', False)
        docs = style.get('detailedContractDocs', False)
        compact = style.get('compactIds', False)
        export_options = style.get('exportOptionsLoader', False)
        fields = [(lower,target['pageId']), (lower+'List',target['listTabId']), (lower+'Detail',target['detailTabId'])]
        values.update(toolbar_defaults_import="",list_toolbar_actions="",detail_toolbar_actions="",fields_adapter_import="",field_adapter_binding="",module_key=key,title=target['title'],grid_key=target['gridKey'],ids_export=ids,fields_export=name.upper()+'_FORM_FIELDS',search_column_id=str(style['searchColumnId']),row_id_column_id=str(target['rowIdColumnId']),
            ids_declaration=f"export const {ids} = {{ " + ', '.join(f'{k}: {v}' for k,v in fields) + ' } as const;' if compact else f"export const {ids} = {{\n" + ''.join(f'  {k}: {v},\n' for k,v in fields) + '} as const;',
            api_imports='apiRequest, createCrudApi' if export_options else 'createCrudApi',
            options_loader=f"\nexport function load{name}Options(signal?: AbortSignal) {{\n  const path = '/{key}/options';\n  return apiRequest<{{ items: {name}Entity[] }}>(path, 'GET', undefined, {{ signal }});\n}}" if export_options else '',
            patch_mutation_types=f'<\n      {name}Entity,\n      {{ id: number; changes: {name}PatchRequest }}\n    >' if expanded else f'<{name}Entity, {{ id: number; changes: {name}PatchRequest }}> ',
            detail_model_import=f'{{\n  empty{name},\n  type {name}Entity,\n  type {name}FormValues,\n}}' if expanded else f'{{ empty{name}, type {name}Entity, type {name}FormValues }}',
            field_projection='\n'.join(f"    {f['fieldName']}: record.{f['fieldName']}," for f in model['formFields']),
            back_to_list=f'onClick: () =>\n        void navigateWithinWorkspace({ids}.{lower}, {ids}.{lower}List),' if expanded else f'onClick: () => void navigateWithinWorkspace({ids}.{lower}, {ids}.{lower}List),',
            row_version_suffix=', rowVersion: record.rowVersion' if model['hasRowVersion'] else '',
            service_doc=f'/// <summary>Typed {name} write use cases; no HTTP/SQL types.</summary>\n' if docs else '',
            query_doc=f'/// <summary>Provider-neutral projected {name} read contract.</summary>' if docs else '/// <summary>Provider-neutral application read contract.</summary>',
            write_doc="/// <summary>\n/// Persistence operations participate in the write executor's single session.\n/// Implementations must not open or commit independent transactions here.\n/// </summary>" if docs else "/// <summary>All coordinated Save operations share the executor's SQL session.</summary>")
        values.update(title_literal="'" + values['title'] + "'", record_key='id', section_binding=f"[{{ id: '{lower}-detail', fields: {name.upper()}_FORM_FIELDS }}]", header_value='query.data?.name', patch_projection=f'...{lower}Binding.getFields(next)', create_projection='values', create_session_type=f'{name}FormValues', edit_context_parameter='', edit_revision_guard='', edit_revision_result='')
        values.update(query_operations=f'    Task<{name}Dto?> GetAsync(int id, CancellationToken ct);\n    Task<{name}OptionsResult> OptionsAsync({name}OptionsRequest request, CancellationToken ct);', write_operations=f'    Task LockAsync(IWriteSession session, CancellationToken ct);\n    Task<{name}Dto?> GetForUpdateAsync(int id, IWriteSession session, CancellationToken ct);\n    Task<{name}Dto> CreateAsync({name}Write values, IWriteSession session, CancellationToken ct);\n    Task<{name}Dto> PatchAsync(int id, {name}Write values, IWriteSession session, CancellationToken ct);\n    Task<bool> DeleteAsync(int id, CancellationToken ct);')
        values['patch_mutation_types'] = values['patch_mutation_types'].rstrip()
        for key, destination in a['imports'].items():
            relative = re.sub(r'\.tsx?$', '', posixpath.relpath(destination, posixpath.dirname(a['relativePath'])))
            values['imports.'+key] = relative if relative.startswith('../') else './'+relative
        text = (pack/manifest[a['templateKey']]).read_text()
        actual = re.sub(r'\{\{\s*model\.([\w.]+)\s*\}\}', lambda m: values[m[1]], text).rstrip()+'\n'
        source, = [p for p in archive.namelist() if p.endswith('/'+a['relativePath'])]
        original = archive.read(source).decode('utf-8-sig')
        assert hashlib.sha256(original.encode()).hexdigest()==a['baselineHash'], a['relativePath']
        expected = original.replace('\r\n','\n').rstrip()+'\n'
        if a['artifactType'] == 'ListHook':
            # Exact reviewed delta: formatting and the already implemented confirmation lock.
            reviewed = {'countries': '2ed2ed31ca5d3ad6a7cc123cff82fb2c7226b1ae05c9edeb07277232093c2ac9',
                        'departments': '8f167c713be2ce4c681f5cfab8e4ae7f0c55322fa2dda5222bc0b7f57f08592e'}
            assert hashlib.sha256(actual.encode()).hexdigest() == reviewed[a['moduleId']], a['relativePath']
            assert actual.index('deleting.current = true;') < actual.index('await confirmApp(')
            assert expected.index('deleting.current = true;') > expected.index('await confirmApp(')
            print('Reviewed intentional race-fix delta:', a['relativePath'])
        elif a['templateKey'].endswith(('Queries', 'WriteRepository')) and a['server']:
            # The independent literal renderer does not invoke Roslyn's blank-line formatting.
            nonblank = lambda text: [line for line in text.splitlines() if line.strip()]
            assert nonblank(actual) == nonblank(expected), a['relativePath']
        else:
            assert actual == expected, a['relativePath']
print(f'PASS: {len(entries)} reviewed templates: exact matches except two hash-pinned race-fix deltas and four interface blank-line formatting differences.')
