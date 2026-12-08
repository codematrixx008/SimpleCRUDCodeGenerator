"""Build an offline grid fixture from the pinned Dec01 seed, not SQL readback."""
import hashlib
import json
import re
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
fixtures = root / 'tests/fixtures/dec01-department'
archive = root / 'baseline/dec01/SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip'
assert hashlib.sha256(archive.read_bytes()).hexdigest() == 'fcaa39ff24e58cfd5384a7c487718f9e1aabdd42332ac491c23ccac9a8ea6617'
with zipfile.ZipFile(archive) as z:
    def read(path):
        return z.read('BTS_Office_Employee/' + path).decode('utf-8-sig')
    sql = read('database/SeedData/005_GridMetadata.sql')
    grid = re.search(r"\(1011,(\d+),(\d+),(\d+),(\d+),'(\w+)',NULL\)", sql)
    assert grid and grid.groups() == ('8380','83801','1102','1','Standard')
    source = re.search(r'\(1011,1011,8380\)', sql)
    assert source
    rows = re.findall(r"\(1011,(\d+),N'([^']+)',(\d+),([01]),([01]),N'([^']+)',([01]),(NULL|N'[^']+')\)",sql)
    assert len(rows) == 6
    snapshot = json.loads((fixtures/'department.snapshot.json').read_text())
    d = snapshot['Document']
    d['AppGrids'] = [dict(GridID=1011,TableID=8380,RowIdColumnId=83801,OpenTabId=1102,SchemaVersion=1)]
    d['AppGridSources'] = [dict(SourceID=1011,GridID=1011,TableID=8380,ParentSourceId=None,RelationId=None)]
    d['AppGridColumns'] = [dict(GridID=1011,ColumnID=int(cid),ColumnHeader=header,ColumnOrder=int(order),IsHidden=hidden=='1',IsLink=link=='1',DisplayType=display,RendererKey=None,ColumnWidth=None,MinWidth=None,Align=None,HeaderAlignment=None,Searchable=search=='1',OptionsJson=None,Pinned=None,ValueKind=None if kind=='NULL' else kind[2:-1],FormatJson=None) for cid,header,order,hidden,link,display,search,kind in rows]
    assert re.search(r"\(1101, N'list', N'List', N'List', 1, NULL, 1011, 1, 1\)",read('database/SeedData/009_ApplicationHierarchy.sql'))
    d['AppTabs']['ChildTabs'].insert(0,dict(TabID=1101,TabName='list',TabTitle='List',TabType='List',SortOrder=1,FormID=None,GridID=1011,IsVisible=True,IsActive=True))
    detail = next(l for l in d['AppLayoutMappings'] if l['TabID']==1102)
    detail['PositionIndex']=1
    d['AppLayoutMappings'].append(dict(detail,LayoutID=910003,TabID=1101,PositionIndex=0,ClientKey='offline-list-placement'))
    d['AppLayoutProperties'].append(dict(LayoutID=910003,Settings={}))
    (fixtures/'department.grid.snapshot.json').write_text(json.dumps(snapshot,indent=2)+'\n')
    review={'reviewOnly':True,**{k:d[k] for k in ('AppGrids','AppGridColumns','AppGridSources')}}
    (fixtures/'department.grid.reference.json').write_text(json.dumps(review,indent=2)+'\n')
    for relative in ('pages/DepartmentList.tsx','ids.ts','model/DepartmentModel.ts'):
        (fixtures/(Path(relative).stem+'.reference'+Path(relative).suffix)).write_text(read('client/src/modules/departments/'+relative))
    # Check the complete fixture column order and types against source-derived values.
    assert [c['ColumnID'] for c in d['AppGridColumns']]==list(range(83801,83807))
    assert len([c for c in d['AppGridColumns'] if not c['IsHidden']])==5
    assert 'departmentList: 1011' in read('client/packages/grid-query-core/src/application-grid-ids.mjs')
    assert 'public sealed record DepartmentDto(int Id, string Code, string Name, bool IsActive, string? CityName, DateTime CreatedUtc, byte[] RowVersion, string? Category = null)' in read('server/ptsOffice.Api/Modules/Departments/Models/DepartmentModels.cs')
print('PASS Dec01 seed-derived six grid columns, one standard grid and one source; exact reference model/list/IDs fixtures. Synthetic Parent Tab and placements, not live SQL.')
