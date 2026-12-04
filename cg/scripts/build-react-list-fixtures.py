"""Build test-only committed layout projections with reviewed original registry IDs.
Do not use these fixtures to seed or replace a live SQL database.
"""
import json
from pathlib import Path
import re
import zipfile

contracts = json.loads(Path('Server/Templates/SmartOffice/react-list-targets.json').read_text())
source = json.loads(Path('tests/fixtures/reference-pair/two-page-committed.json').read_text())
archive = next(Path('baseline').glob('*.zip'))
with zipfile.ZipFile(archive) as z:
    sql = z.read('BTS_Office_Employee/database/Utilities/Combined_Setup.sql').decode('utf-8-sig')
output = Path('tests/fixtures/react-list')
output.mkdir(exist_ok=True)
for target in contracts:
    d = source['Document']
    table = target['tableId']
    page = next(p for p in d['AppPages'] if p['PrimaryTableID'] == table).copy()
    root = next(p for p in d['AppLayoutMappings'] if p['PageID'] == page['PageID'])
    layouts = [root.copy()]
    for parent in layouts:
        layouts.extend(p.copy() for p in d['AppLayoutMappings'] if p['ParentLayoutID'] == parent['LayoutID'])
    layout_ids = {p['LayoutID'] for p in layouts}
    tab_ids = {p['TabID'] for p in layouts if p['TabID'] is not None}
    parent_tabs = [p.copy() for p in d['AppTabs']['Tabs'] if p['TabID'] in tab_ids]
    children = [p.copy() for p in d['AppTabs']['ChildTabs'] if p['TabID'] in tab_ids]
    list_tab = next(p for p in children if p['TabType'] == 'List')
    detail = next(p for p in children if p['TabType'] == 'Detail')
    old_list, old_detail = list_tab['TabID'], detail['TabID']
    grid_id = target['gridId']
    page['PageID'] = target['pageId']
    page['PageTitle'] = target['title']
    list_tab.update(TabID=target['listTabId'], GridID=grid_id)
    detail.update(TabID=target['detailTabId'])
    layouts[0]['PageID'] = page['PageID']
    for p in layouts:
        if p['TabID'] == old_list: p['TabID'] = list_tab['TabID']
        elif p['TabID'] == old_detail: p['TabID'] = detail['TabID']
    columns = []
    # Original seed rows, not fabricated static schema output.
    for m in re.finditer(r"^\s*\("+str(grid_id)+r",(\d+),N'([^']+)',(\d+),([01]),([01]),N'([^']+)',([01]),(NULL|N'[^']+')\)",sql,re.M):
        cid, header, order, hidden, link, display, search, value_kind = m.groups()
        columns.append(dict(GridID=grid_id, ColumnID=int(cid), ColumnHeader=header, ColumnOrder=int(order), IsHidden=hidden=='1', IsLink=link=='1', DisplayType=display, RendererKey=None, ColumnWidth=None, MinWidth=None, Align=None, HeaderAlignment=None, Searchable=search=='1', OptionsJson=None, Pinned=None, ValueKind=None if value_kind=='NULL' else value_kind[2:-1], FormatJson=None))
    assert len(columns) in (4,6)
    assert f"({grid_id},{table},{target['rowIdColumnId']},{target['detailTabId']},1)" in sql
    assert f"({grid_id},{grid_id},{table})" in sql
    fixture = dict(SchemaVersion=3, DeletedPageIDs=[], Revisions={str(page['PageID']):'list-fixture-revision'}, AppPages=[page], AppTabs=dict(Tabs=parent_tabs,ChildTabs=children), AppSections=[p for p in d['AppSections'] if p['SectionID'] in {l['SectionID'] for l in layouts}], AppColumns=dict(DbColumns=[p for p in d['AppColumns']['DbColumns'] if p['TableID']==table]), AppLayoutMappings=layouts, AppLayoutProperties=[p for p in d['AppLayoutProperties'] if p['LayoutID'] in layout_ids], AppGrids=[dict(GridID=grid_id,TableID=table,RowIdColumnId=target['rowIdColumnId'],OpenTabId=target['detailTabId'],SchemaVersion=1)], AppGridColumns=columns, AppGridSources=[dict(SourceID=grid_id,GridID=grid_id,TableID=table,ParentSourceId=None,RelationId=None)], ToolbarActions=[dict(p,ChildTabId=list_tab['TabID']) for p in d['ToolbarActions'] if p['ChildTabId']==old_list])
    (output/(target['moduleKey']+'.json')).write_text(json.dumps(dict(Document=fixture,Columns=[p for p in source['Columns'] if p['TableId']==table]),indent=2)+'\n')
