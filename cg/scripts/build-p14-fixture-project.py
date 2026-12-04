"""Assemble a disposable synthetic project using the native shared module pack.

Never changes the production registry or the reviewed baseline. --verify-source
checks fixture deployment and dispatch assembly without pretending to run .NET.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SKELETON = ROOT / 'Server/Templates/SmartOffice/Skeleton/files'
MANIFEST = ROOT / 'tests/fixtures/workspace/pos-project.json'
SERVER = 'server/ptsOffice.Api/Modules/'
OPTIONS = 'client/src/framework/dropdowns/options/'


def replace_once(source: str, old: str, new: str) -> str:
    if source.count(old) != 1:
        raise ValueError(f'Expected exactly one reviewed anchor: {old[:100]}')
    return source.replace(old, new, 1)


def identifier(value: str) -> str:
    if not re.fullmatch(r'[A-Za-z][A-Za-z0-9_]*', value):
        raise ValueError(f'Unsafe fixture identifier: {value}')
    return value


def sql_text(value: str | None) -> str:
    return 'NULL' if value is None else "N'" + value.replace("'", "''") + "'"


def lower(value: str) -> str:
    return value[0].lower() + value[1:]


def load_entities() -> list[dict]:
    entities = json.loads(MANIFEST.read_text(encoding='utf-8'))
    for key in ('tableId', 'gridId', 'pageId', 'name', 'tableName'):
        if len({e[key] for e in entities}) != len(entities):
            raise ValueError(f'Duplicate {key}')
    by_name = {e['name']: e for e in entities}
    by_table = {e['tableName']: e for e in entities}
    used_columns = set()
    for e in entities:
        identifier(e['name']); identifier(e['tableName'])
        if not (9901 <= e['tableId'] <= 9999 and 1900 <= e['gridId'] <= 1999 and
                6000 <= e['pageId'] <= 6900 and e['pageId'] % 100 == 0):
            raise ValueError('Fixture identity outside reserved range')
        columns = [e['tableId'] * 10] + [f['columnId'] for f in e['fields']]
        if len(set(columns)) != len(columns) or used_columns.intersection(columns):
            raise ValueError('Duplicate fixture column')
        used_columns.update(columns)
        for f in e['fields']:
            identifier(f['physicalName']); identifier(f['fieldName'])
            if f['fieldName'] != lower(f['physicalName']):
                raise ValueError('Invalid fixture wire identity')
            definition = f['sqlDefinition']
            if f['dataType'] == 'text':
                length = f['physicalMaxLength']
                if type(length) is not int or not 1 <= length <= 4000 or definition != f"{f['physicalName']} NVARCHAR({length}) NOT NULL":
                    raise ValueError('Invalid fixture text DDL')
            elif f['dataType'] == 'integer':
                match = re.fullmatch(r'([A-Za-z][A-Za-z0-9_]*) INT NULL REFERENCES dbo\.([A-Za-z][A-Za-z0-9_]*)\(Id\)', definition)
                if not match or match[1] != f['physicalName'] or match[2] not in by_table:
                    raise ValueError('Invalid fixture reference DDL')
                owner = by_table[match[2]]
                if owner is not e and owner['name'] not in e['dependencies']:
                    raise ValueError('Undeclared fixture FK dependency')
                if f.get('source') != lower(owner['tableName']):
                    raise ValueError('Fixture source/FK mismatch')
            else:
                raise ValueError('Unsupported fixture data type')
    ordered, visiting, visited = [], set(), set()

    def visit(name: str) -> None:
        if name in visited:
            return
        if name in visiting or name not in by_name:
            raise ValueError('Invalid fixture dependency graph')
        visiting.add(name)
        for dep in by_name[name]['dependencies']:
            visit(dep)
        visiting.remove(name)
        visited.add(name)
        ordered.append(by_name[name])

    for e in entities:
        visit(e['name'])
    return ordered


def option_policies(entities: list[dict]) -> dict[str, tuple[str, str | None, str | None]]:
    policies = {lower(e['tableName']): (e['tableName'], None, None) for e in entities}
    by_table = {e['tableName']: e for e in entities}
    for e in entities:
        for f in e['fields']:
            if not f.get('dependsOn'):
                continue
            dependency = json.loads(f['dependsOn'])
            if len(dependency) != 1:
                raise ValueError('Fixture supports one explicit parent filter')
            wire, field = next(iter(dependency.items()))
            identifier(wire)
            if not any(x['fieldName'] == field for x in e['fields']):
                raise ValueError('Unknown dependent field')
            table = policies[f['source']][0]
            parent = next((x for x in by_table[table]['fields'] if x['fieldName'] == wire and x['dataType'] == 'integer'), None)
            if parent is None:
                raise ValueError('Unknown physical filter')
            policies[f['source']] = (table, wire, parent['physicalName'])
    return policies


def grid_dispatch(core: str, wrapper: str, entities: list[dict]) -> tuple[str, str]:
    ids = ', '.join(str(e['gridId']) for e in entities)
    core = replace_once(core, '1030, 1031, 1032) OR @GridId', f'1030, 1031, 1032, {ids}) OR @GridId')
    cases = ' '.join(f"WHEN {e['gridId']} THEN {e['tableId']}" for e in entities)
    core = replace_once(core, 'WHEN 1032 THEN 8580 END;', f'WHEN 1032 THEN 8580 {cases} END;')
    branches = ''.join(f"      WHEN {e['gridId']} THEN N' FROM dbo.[{e['tableName']}] AS r '\n" for e in entities)
    core = replace_once(core, '    SET @From=CASE @GridId\n', '    SET @From=CASE @GridId\n' + branches)
    # Restrict all fixture projections to their explicit physical table/column inventory.
    checks = []
    for e in entities:
        columns = ','.join(sql_text(c) for c in ['Id'] + [f['physicalName'] for f in e['fields']])
        checks.append(f"    IF @GridId={e['gridId']} AND EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>{sql_text(e['tableName'])} OR ColumnName NOT IN ({columns})) THROW 51207,'Unapproved fixture projection',1;")
    core = replace_once(core, '    -- Chooser is metadata-only;', '\n'.join(checks) + '\n    -- Chooser is metadata-only;')
    wrapper = replace_once(wrapper, '1027, 1028, 1029)\n', f'1027, 1028, 1029, {ids})\n')
    return core, wrapper


def option_dispatch(sql: str, policies: dict) -> str:
    all_sources = ','.join(sql_text(s) for s in policies)
    parents = ','.join(sql_text(s) for s, (_, wire, _) in policies.items() if wire)
    sql = replace_once(sql, "N'Role',N'EmployeeManager')", f"N'Role',N'EmployeeManager',{all_sources})")
    sql = replace_once(sql, "N'City',N'CityByState')))\n", f"N'City',N'CityByState',{parents})))\n")
    sql = replace_once(sql, "N'StateByCountry',N'CityByState') AND ParentId IS NULL", f"N'StateByCountry',N'CityByState',{parents}) AND ParentId IS NULL")
    branches = []
    for source, (table, wire, physical) in policies.items():
        cells = f', [{physical}] AS [cells.{wire}]' if wire else ''
        parent = f'[{physical}]=@parent' if wire else '1=1'
        branches.append(f"""        ELSE IF @source = {sql_text(source)}
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], Name AS [displayText], CONVERT(bit,0) AS [disabled]{cells}
                FROM dbo.[{table}] WHERE {parent}
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(Name)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY Name, Id FOR JSON PATH);
""")
    return replace_once(sql, '        INSERT @result VALUES', ''.join(branches) + '        INSERT @result VALUES')


def metadata(entities: list[dict]) -> tuple[str, dict]:
    lines = ['SET XACT_ABORT ON;', 'BEGIN TRANSACTION;']
    ui = {'pages': [], 'tabs': [], 'sections': [], 'rows': []}
    for e in entities:
        t, g, p, name, table = (e[k] for k in ('tableId', 'gridId', 'pageId', 'name', 'tableName'))
        row_id, list_id, detail_id = t * 10, p + 1, p + 2
        section_name = lower(name) + '-detail'
        base = 1000000 + t * 100
        page_layout, parent_layout, list_layout, detail_layout = (base + i for i in range(4))
        lines.extend([
            f"IF EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId={t} OR TableName={sql_text(table)}) THROW 51001,'Fixture metadata already exists',1;",
            f'INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES ({t},{sql_text(table)},{row_id},{sql_text(name)});',
            f"INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,FieldName,ColumnHeader,IncludedInForm,IsReadOnly) VALUES ({row_id},{t},N'Id',N'integer',N'id',N'ID',0,1);",
            f'INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion) VALUES ({g},{t},{row_id},{detail_id},1);',
            f'INSERT dbo.AppGridSources(SourceId,GridId,TableId) VALUES ({g},{g},{t});',
            f"INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,Searchable,DisplayType) VALUES ({g},{row_id},N'ID',0,1,0,N'integer');",
            f'INSERT dbo.AppPages(PageID,PageName,PageTitle,PageKey,PrimaryTableID,ShowInMenu,SortOrder,IsActive) VALUES ({p},{sql_text(name)},{sql_text(name)},{sql_text(lower(table))},{t},1,{p},1);',
            f"INSERT dbo.AppTabs(TabID,TabName,TabTitle,TabType,SortOrder,GridID) VALUES ({p},{sql_text(lower(table))},{sql_text(name)},N'Parent',1,NULL),({list_id},N'list',N'List',N'List',1,{g}),({detail_id},N'detail',N'Detail',N'Detail',2,NULL);",
            f"INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,IsCollapsible,DefaultExpanded) VALUES ({t},{sql_text(section_name)},{sql_text(name)},N'Form',1,0,1);",
            f"INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,PageID,PositionIndex) VALUES ({page_layout},'Page',{p},1);",
            f"INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,TabID,PositionIndex) VALUES ({parent_layout},'Tab',{page_layout},{p},1),({list_layout},'Tab',{parent_layout},{list_id},1),({detail_layout},'Tab',{parent_layout},{detail_id},2);",
            f"INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex,RowNo,ColumnNo,RowSpan,ColSpan) VALUES ({t},'Section',{detail_layout},{t},1,1,1,1,12);",
        ])
        source = f'posfixture/{name.lower()}/module.ts'
        ui['pages'].append(dict(source=source, pageId=p, pageName=name, pageTitle=name, pageKey=lower(table), primaryTableId=t, showInMenu=True, sortOrder=p, isActive=True, layoutId=page_layout, positionIndex=1))
        for tid, title, kind, lid, parent, grid, order in ((p,name,'Parent',parent_layout,page_layout,None,1),(list_id,'List','List',list_layout,parent_layout,g,1),(detail_id,'Detail','Detail',detail_layout,parent_layout,None,2)):
            ui['tabs'].append(dict(source=source, tabId=tid, tabName=lower(table) if kind=='Parent' else title.lower(), tabTitle=title, tabType=kind, sortOrder=order, formId=None, gridId=grid, isVisible=True, isActive=True, layoutId=lid, parentLayoutId=parent, positionIndex=order))
        ui['sections'].append(dict(source=f'posfixture/{name.lower()}/form/{name}DetailForm.tsx', sectionId=t, sectionName=section_name, sectionTitle=name, sectionType='Form', formId=None, gridId=None, sortOrder=1, isCollapsible=False, defaultExpanded=True, isVisible=True, layoutId=t, parentLayoutId=detail_layout, positionIndex=1))
        for index, f in enumerate(e['fields'], 1):
            c, physical, wire, typ, control = (f[k] for k in ('columnId','physicalName','fieldName','dataType','controlType'))
            length = f.get('physicalMaxLength') or 'NULL'
            source_key = f.get('source')
            lines.append(f'INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,FieldName,ColumnHeader,ControlType,ValueKind,IsRequired,[Length],IncludedInForm,SourceKey) VALUES ({c},{t},{sql_text(physical)},{sql_text(typ)},{sql_text(wire)},{sql_text(physical)},{sql_text(control)},{sql_text("integer" if typ=="integer" else None)},{int(not f["nullable"])},{length},1,{sql_text(source_key)});')
            if source_key:
                lines.append(f"INSERT dbo.AppColumnProperties(TableId,ColumnId,ValueAdapterKey,OptionLoadingMode,OptionSearchMode,OptionDependsOnJson) VALUES ({t},{c},'NullableNumericOption','lazy','local',{sql_text(f.get('dependsOn'))});")
            lines.append(f'INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsLink,Searchable,DisplayType) VALUES ({g},{c},{sql_text(physical)},{index},{int(wire=="name")},{int(typ=="text")},{sql_text(typ)});')
            lines.append(f"INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,ColumnID,PositionIndex,RowNo,ColumnNo,RowSpan,ColSpan) VALUES ({base+10+index},'Control',{t},{c},{index},{index},1,1,12);")
    lines.extend(['COMMIT TRANSACTION;', 'GO'])
    return '\n'.join(lines) + '\n', ui


def patch_host(files: dict[str, str], entities: list[dict], policies: dict, ui: dict) -> None:
    def edit(path: str, old: str, new: str) -> None:
        files[path] = replace_once(files[path], old, new)
    ids = ' or '.join(str(e['gridId']) for e in entities)
    edit(SERVER+'Grids/Data/GridRepository.cs', '        1003 or 1004 or', f'        {ids} => "dbo.usp_LiveApplicationGrid_Execute",\n        1003 or 1004 or')
    entries = ''.join(f'            {e["gridId"]} => ({e["tableId"]}, "{e["tableName"]}", "Id", {e["tableId"]*10}),\n' for e in entities)
    edit(SERVER+'Grids/Data/GridMetadataLoader.cs', '            1011 =>', entries + '            1011 =>')
    entries = ''.join(f'        [{e["gridId"]}] = null,\n' for e in entities)
    edit(SERVER+'Grids/Services/GridExportCatalog.cs', '        [1003] = null,', entries + '        [1003] = null,')
    entries = ''.join(f'        ["{s}"] = ({json.dumps(wire) if wire else "null"}, {str(bool(wire)).lower()}, false),\n' for s, (_,wire,_) in policies.items())
    edit(SERVER+'Options/Infrastructure/OptionsHttpRequestReader.cs', '        ["Department"]', entries + '        ["Department"]')
    old = 'var key = query.SourceKey is "State" or "StateByCountry" ? "countryId" : "stateId";'
    cases = ''.join(f'"{s}" => "{wire}", ' for s, (_,wire,_) in policies.items() if wire)
    edit(SERVER+'Options/Services/OptionsQueryService.cs', old, 'var key = query.SourceKey switch { '+cases+'"State" or "StateByCountry" => "countryId", _ => "stateId" };')
    edit(OPTIONS+'contracts.ts', "'EmployeeManager'] as const", "'EmployeeManager', "+', '.join(repr(s) for s in policies)+'] as const')
    entries = ''.join(f"  if (source === '{s}') return {{ key: '{wire}', required: true }};\n" for s, (_,wire,_) in policies.items() if wire)
    edit(OPTIONS+'contracts.ts', "  if (source === 'State'", entries + "  if (source === 'State'")
    # Activate only these synthetic sources, exclusively in the disposable host.
    edit(OPTIONS+'activation.ts', 'new Set(employeeEnvironment.optionSourceTestSources)', 'new Set([...employeeEnvironment.optionSourceTestSources, '+', '.join(repr(s) for s in policies)+'])')
    edit(OPTIONS+'schemaBinding.ts', "filter === 'countryId' || filter === 'stateId'", "filter === 'countryId' || filter === 'stateId'" + "".join(" || filter === " + repr(wire) for wire in sorted({wire for _, wire, _ in policies.values() if wire})))
    path = 'client/src/app/metadata/applicationMetadata.json'
    data = json.loads(files[path])
    for group in ui:
        data[group].extend(ui[group])
    files[path] = json.dumps(data, indent=2) + '\n'


def source_bundle(entities: list[dict], ddl: dict[str, str]) -> tuple[dict[str, str], str]:
    policies = option_policies(entities)
    names = [SERVER+'Grids/Data/GridRepository.cs', SERVER+'Grids/Data/GridMetadataLoader.cs', SERVER+'Grids/Services/GridExportCatalog.cs', SERVER+'Options/Infrastructure/OptionsHttpRequestReader.cs', SERVER+'Options/Services/OptionsQueryService.cs', OPTIONS+'contracts.ts', OPTIONS+'activation.ts', OPTIONS+'schemaBinding.ts', 'client/src/app/metadata/applicationMetadata.json']
    files = {path: (SKELETON / path).read_text(encoding='utf-8-sig') for path in names}
    seed, ui = metadata(entities)
    patch_host(files, entities, policies, ui)
    with zipfile.ZipFile(next((ROOT/'baseline').glob('*.zip'))) as baseline:
        def read(path: str) -> str:
            matches = [n for n in baseline.namelist() if n.endswith('/database/'+path)]
            if len(matches) != 1:
                raise ValueError('Missing or ambiguous baseline SQL '+path)
            return baseline.read(matches[0]).decode('utf-8-sig').replace('\r\n','\n')
        setup = read('Utilities/Combined_Setup.sql')
        core, wrapper = grid_dispatch(read('StoredProcedures/001_usp_Grid_ExecuteCore.sql'), read('StoredProcedures/usp_LiveApplicationGrid_Execute.sql'), entities)
        options = option_dispatch(read('StoredProcedures/SP_AppOptions_Get.sql'), policies)
    # Keep the original reviewed setup unchanged, then append only the disposable extension.
    extension = '\n-- P14 DISPOSABLE FIXTURE ONLY\n' + '\n'.join(ddl[e['tableName']] for e in entities) + '\n' + seed + '\n' + core + '\n' + wrapper + '\n' + options
    return files, setup.rstrip()+'\n'+extension


def oracle_ddl(entities: list[dict]) -> dict[str, str]:
    return {e['tableName']: 'CREATE TABLE dbo.['+e['tableName']+'] (\n    Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,\n    '+',\n    '.join(f['sqlDefinition'] for f in e['fields'])+'\n);\nGO\n' for e in entities}


def verify_source(entities: list[dict]) -> None:
    files, sql = source_bundle(entities, oracle_ddl(entities))
    assert (files, sql) == source_bundle(entities, oracle_ddl(entities))
    for e in entities:
        t,g,p = e['tableId'],e['gridId'],e['pageId']
        assert f'WHEN {g} THEN {t}' in sql and f'WHEN {g} THEN N\' FROM dbo.[{e["tableName"]}] AS r' in sql
        assert f'VALUES ({g},{t},{t*10},{p+2},1)' in sql
        assert f'{g} => ({t}, "{e["tableName"]}", "Id", {t*10})' in files[SERVER+'Grids/Data/GridMetadataLoader.cs']
    for source, (table, wire, physical) in option_policies(entities).items():
        assert f'ELSE IF @source = N\'{source}\'' in sql
        assert f'FROM dbo.[{table}] WHERE' in sql
        assert repr(source) in files[OPTIONS+'contracts.ts']
        assert f'["{source}"]' in files[SERVER+'Options/Infrastructure/OptionsHttpRequestReader.cs']
        if wire:
            assert f'[{physical}]=@parent' in sql and f'[cells.{wire}]' in sql
    assert sql.index('CREATE TABLE dbo.[FixtureCategories]') < sql.index('CREATE TABLE dbo.[FixtureProducts]')
    try:
        replace_once('a a', 'a', 'b')
    except ValueError:
        pass
    else:
        raise AssertionError('Ambiguous anchor accepted')
    print(f'PASS: {len(entities)} synthetic identities, topological DDL, metadata, 9 host overlays, GridID and options policies; deterministic source assembly (not native rendering).')
    # Exercise the actual overlaid central option binding, not just its source tokens.
    with tempfile.TemporaryDirectory(prefix='p14-option-contract-') as temp:
        for name in ('contracts.ts', 'schemaBinding.ts'):
            (Path(temp)/name).write_text(files[OPTIONS+name], encoding='utf-8')
        env = dict(os.environ)
        if not (ROOT/'node_modules/typescript').exists() and not env.get('NODE_PATH'):
            env['NODE_PATH'] = subprocess.check_output(['npm', 'root', '-g'], text=True).strip()
        subprocess.run(['node', str(ROOT/'scripts/test-p14-option-overlay.cjs'), temp], check=True, env=env, cwd=ROOT)



def build(entities: list[dict], output: Path) -> None:
    if output.exists():
        raise ValueError('Fixture output must be a new directory')
    with tempfile.TemporaryDirectory(prefix='p14-fixture-') as temp:
        rendered = Path(temp)/'rendered'
        env = dict(os.environ, SMARTOFFICE_P14_FIXTURE_OUTPUT=str(rendered))
        subprocess.run(['dotnet','run','--project',str(ROOT/'tests/CodeGenerator.Generation.Tests'),'--',str(ROOT),'--p14-generic-fixture'],check=True,env=env)
        actual = [p for p in rendered.rglob('*') if p.is_file()]
        if len(actual) != 87:
            raise ValueError('Native fixture output inventory mismatch')
        ddl = {e['tableName']:(rendered/'database/Review/Fixture'/f"{e['tableName']}.sql").read_text(encoding='utf-8') for e in entities}
        files, sql = source_bundle(entities, ddl)
        project = Path(temp)/'project'
        shutil.copytree(SKELETON, project)
        allowed_replacements = {'client/src/app/generated/modules.ts','server/ptsOffice.Api/Generated/GeneratedModuleRegistration.cs'}
        for path in actual:
            relative = path.relative_to(rendered).as_posix()
            dest = project/relative
            if dest.exists() and relative not in allowed_replacements:
                raise ValueError('Unexpected fixture collision: '+relative)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path,dest)
        for relative, text in files.items():
            (project/relative).write_text(text,encoding='utf-8')
        setup = project/'database/Utilities/Combined_Setup.sql'
        setup.parent.mkdir(parents=True,exist_ok=True)
        setup.write_text(sql,encoding='utf-8')
        (project/'FIXTURE_ONLY.md').write_text('Disposable synthetic P14 test project. Never deploy to an existing or production database. Run Combined_Setup.sql in SQLCMD mode on a new database; build client and server independently. No production registry changes.\n',encoding='utf-8')
        output.parent.mkdir(parents=True,exist_ok=True)
        shutil.copytree(project,output)
    print('Native fixture assembly completed:',output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--verify-source', action='store_true')
    mode.add_argument('--build', type=Path)
    args = parser.parse_args()
    entities = load_entities()
    if args.verify_source:
        verify_source(entities)
    else:
        build(entities,args.build.resolve())
