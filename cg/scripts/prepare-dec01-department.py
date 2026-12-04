#!/usr/bin/env python3
"""Derive an offline Department snapshot from the Dec 01 SQL seed + authored JSX.
The control placement is a synthetic test fixture, never a claim of persisted SQL data.
"""
import json
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'tests/fixtures/dec01-department'
ARCHIVE = ROOT / 'baseline/dec01/SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip'
PREFIX = 'BTS_Office_Employee/'


def values(line):
    tokens = re.findall(r"N?'(?:[^']|'')*'|NULL|-?\d+(?:\.\d+)?", line)
    result = []
    for token in tokens:
        if token == 'NULL': result.append(None)
        elif "'" in token: result.append(token[token.index("'")+1:-1].replace("''", "'"))
        elif '.' in token: result.append(float(token))
        else: result.append(int(token))
    return result


def insert_rows(sql, variable, table_id):
    match = re.search(r'INSERT\s+@' + variable + r'\s*\(([^\n]+)\)\s*VALUES\s*\n(.*?)\s*;', sql, re.S | re.I)
    assert match, variable
    keys = re.findall(r'\[([^\]]+)\]', match.group(1))
    rows=[]
    for line in match.group(2).splitlines():
        if not re.match(r'\s*\(' + str(table_id) + r',', line): continue
        row = values(line)
        assert len(row) == len(keys), (len(row), len(keys), line)
        rows.append(dict(zip(keys, row)))
    return rows


def main():
    DEST.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(ARCHIVE) as z:
        def read(p): return z.read(PREFIX+p).decode('utf-8-sig')
        sql=read('database/SeedData/027_AppColumnMetadata.sql')
        layout=read('database/SeedData/009_ApplicationHierarchy.sql')
        schema=read('client/src/modules/departments/config/department.schema.ts')
        form=read('client/src/modules/departments/form/DepartmentDetailForm.tsx')
        model=read('client/src/modules/departments/model/DepartmentModel.ts')
        table=read('database/Tables/011_Department.sql')
    core=insert_rows(sql,'core',8380)
    extension_name=re.search(r'DECLARE @(\w+) TABLE\(\[TableId\] int NOT NULL, \[ColumnId\] int NOT NULL, \[ValueAdapterKey\]',sql,re.I).group(1)
    ext=insert_rows(sql,extension_name,8380)
    assert len(core)==7 and len(ext)==2
    bits={'IsRequired','IsReadOnly','IsHidden','IncludedInForm','IsDisabled','Clearable','Searchable','Creatable'}
    byid={x['ColumnId']:x for x in core}
    for row in ext: byid[row['ColumnId']].update(row)
    for row in core:
        for k in bits:
            if row.get(k) is not None: row[k]=bool(row[k])
    order=re.findall(r'fieldName="([^"]+)"',form)
    assert order==['code','name','cityName','category','isActive']
    assert "(900004, N'Page', NULL, 1100," in layout
    assert "(910004, N'Tab', 900004, NULL, 1102," in layout
    assert "(930010, N'Section', 910004, NULL, NULL, 110201," in layout
    # Fail rather than assuming that the reference still lacks control rows.
    assert not re.search(r"\(\d+,\s*N'Control',\s*930010,",layout)
    assert 'RowVersion  ROWVERSION' in table
    old=json.loads((ROOT/'tests/fixtures/generation/departments.json').read_text())
    doc=old['Document']; doc['Revisions']={'1100':'dec01-offline-fixture-revision'}
    doc['AppPages'][0].update(PageID=1100,PageName='Department',PageTitle='Departments',PageKey='departments',SortOrder=4)
    detail=doc['AppTabs']['ChildTabs'][0]; detail.update(TabID=1102,TabName='detail',TabTitle='Detail',SortOrder=2)
    # Synthetic parent for the approved Designer contract; never change reference seed IDs.
    parent=doc['AppTabs']['Tabs'][0]; parent.update(TabID=990001,TabName='Department',TabTitle='Department',TabType='Tab',IsVisible=False)
    doc['AppTabs']={'Tabs':[parent],'ChildTabs':[detail]}
    doc['AppSections'][0].update(SectionID=110201,SectionName='department-detail',SectionTitle='Department',SortOrder=1,IsCollapsible=True)
    rows=doc['AppLayoutMappings']
    remap={1:900004,2:990002,3:910004,4:930010,**{i:940000+i for i in range(5,10)}}
    for row in rows:
        oldid=row['LayoutID']; row['LayoutID']=remap[oldid]
        row['ParentLayoutID']=None if oldid==1 else remap[row['ParentLayoutID']]
        row['PageID']=1100 if oldid==1 else None;row['TabID']=990001 if oldid==2 else 1102 if oldid==3 else None;row['SectionID']=110201 if oldid==4 else None
        if row['LayoutType']=='Control':
            row['RowNo']=row['PositionIndex']+1;row['ColumnNo']=1;row['ColSpan']=6;row['ClientKey']='offline-placement-'+str(row['ColumnID'])
        if row['LayoutType']=='Section': row.update(RowNo=1,ColumnNo=1,RowSpan=5,ColSpan=6)
    doc['AppLayoutMappings']=rows
    settings={900004:{'LayoutUnits':12,'TabControl':True},990002:{'TableID':8380},930010:{'SectionColumns':6,'AutoHeight':True}}
    doc['AppLayoutProperties']=[{'LayoutID':r['LayoutID'],'Settings':settings.get(r['LayoutID'],{})} for r in rows]
    doc['AppColumns']['DbColumns']=[{'ColumnID':r['ColumnId'],'TableID':r['TableId']} for r in core]
    assert [byid[r['ColumnID']]['FieldName'] for r in rows if r['LayoutType']=='Control']==order
    snapshot={'Document':doc,'Columns':core}
    (DEST/'department.snapshot.json').write_text(json.dumps(snapshot,indent=2)+'\n')
    (DEST/'department.schema.reference.ts').write_text(schema)
    (DEST/'DepartmentDetailForm.reference.tsx').write_text(form)
    (DEST/'DepartmentModel.reference.ts').write_text(model)
    (DEST/'README.md').write_text('''# Dec 01 Department fixture\n\nCore and extension values are extracted from the authoritative 027 SQL seed. Page, Detail Tab and Section identities come from 009. The seed has no Department control placements. The explicit hidden Parent Tab (TabID 990001, LayoutID 990002), five control rows and revision are **synthetic**, based on authored JSX order, for offline resolver verification only. This is not live SQL readback and does not change any reference or Generator database. Geometry is illustrative one-based fixture geometry.\n''')
    print('PASS fresh Department fixture: 7 core rows, 2 extension rows, 5 synthetic controls, mandatory hidden Parent Tab in synthetic Designer hierarchy; RowVersion excluded from form.')

if __name__=='__main__': main()
