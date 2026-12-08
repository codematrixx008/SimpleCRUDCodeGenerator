"""DPA-V1 current Department fixture and source/metadata contract preflight.
No live SQL, C# or Scriban execution; do not mistake for generated content parity.
"""
from pathlib import Path
import hashlib,json,re,subprocess,sys
from reference_roots import reference_root
root=Path(__file__).resolve().parents[1]; ref=reference_root(); fixtures=root/'tests/fixtures/ar02-reverse'
snapshot=json.loads((fixtures/'departments.json').read_text()); doc=snapshot['Layout']['Document']; cols={c['ColumnName']:c for c in snapshot['Layout']['Columns']}
assert set(cols)=={'Id','Code','Name','CityName','IsActive','CreatedUtc','Category','RowVersion'}
version=cols['RowVersion']; assert version['FieldName']=='rowVersion' and version['DataType']=='text' and version['SqlDataType']=='rowversion' and version['SqlIsRowVersion'] is True
assert version['SqlIsNullable'] is False and version['SqlIsIdentity'] is False and version['SqlIsComputed'] is False and version['IncludedInForm'] is False and version['IsReadOnly'] is True and version['IsHidden'] is True
assert version['ColumnId'] not in [x['ColumnID'] for x in doc['AppLayoutMappings'] if x['LayoutType']=='Control']
assert version['ColumnId'] not in [x['ColumnID'] for x in doc['AppGridColumns']]
assert len(doc['AppColumns']['DbColumns'])==8 and len(doc['AppGridColumns'])==6 and doc['AppGrids'][0]['GridID']==1011
assert cols['CreatedUtc']['SqlScale']==3 and cols['Category']['Length']==30 and cols['IsActive']['SqlDefaultExpression']=='1'
assert [o['Value'] for o in json.loads(cols['Category']['OptionsJson'])]==['operations','support','management']
assert all(json.loads(cols[n]['ValidationSettingsJson'])['WritePolicy']=={'Normalize':'trim'} for n in ['Name','Code','CityName','Category'])
assert all(json.loads(cols[n]['ValidationSettingsJson'])['EmptyValue'] is None for n in ['CityName','Category'])
ddl=(ref/'database/Tables/011_Department.sql').read_text(); assert re.search(r'CreatedUtc\s+DATETIME2\(3\)',ddl) and re.search(r'Category\s+NVARCHAR\(30\)',ddl) and re.search(r'RowVersion\s+ROWVERSION\s+NOT NULL',ddl)
assert [cols[k]['FieldName'] for k in ['Code','Name','CityName','Category','IsActive']]==[next(c['FieldName'] for c in cols.values() if c['ColumnId']==x['ColumnID']) for x in sorted([m for m in doc['AppLayoutMappings'] if m['LayoutType']=='Control'],key=lambda x:x['PositionIndex'])]
print('PASS eight explicit SQL fields, revision excluded from layout/grid, preserved control order, GridID and approved policies')
# Fixture regeneration should be reproducible, and not alter other module fixtures.
paths=[fixtures/'departments.json', fixtures/'reverse-evidence.json',fixtures/'countries.json',fixtures/'states.json',fixtures/'cities.json']
prior=[p.read_bytes() for p in paths]
subprocess.run([sys.executable,str(root/'scripts/build-ar02-reverse-fixtures.py'),'--department'],check=True)
assert [p.read_bytes() for p in paths]==prior
print('PASS deterministic Department fixture refresh; other module fixtures untouched')
sql=(root/'database/Department_Pilot_Metadata_Reviewed.sql').read_text()
assert 'DECLARE @NewRowVersionColumnId int = NULL' in sql and 'sys.sp_getapplock' in sql and 'ROLLBACK TRANSACTION' in sql
assert 'ColumnId=@NewRowVersionColumnId' in sql and 'UPDATE dbo.AppColumns SET FieldName' in sql and '83808' not in sql
assert not re.search(r'\b(?:ALTER|DROP|CREATE)\s+TABLE\b|\bsys\.(?:columns|tables)\b',sql,re.I)
assert all(x in sql for x in ['N\'rowversion\'','SqlIsRowVersion=1','N\'datetime2\',0,0,NULL,3','N\'nvarchar\',1,0,30','Custom validation settings exist','Custom Category options exist'])
print('PASS reviewed SQL uses explicit live ID, transaction/lock, no DDL or catalog discovery; SQL not executed')
react=(root/'Server/CodeGeneration/TokenBuilders/ReactTokenBuilder.cs').read_text(); hook=(root/'Server/CodeGeneration/TokenBuilders/DetailHookTokenBuilder.cs').read_text(); backend=(root/'Server/CodeGeneration/TokenBuilders/RepositoryServiceTokenBuilder.cs').read_text()
assert 'f.SqlIsNullable == true' in react and 'f.FormSchema.TryGetValue("EmptyValue", out var empty) && empty is null' in react
assert 'context.expectedVersion' in hook and 'version.WireName}: revision' in hook
assert 'Convert.ToBase64String(current.' in backend and 'ROW_VERSION_CONFLICT' in backend and 'WITH (UPDLOCK)' in backend
popup=(ref/'client/src/modules/departments/popups/DepartmentManagePopup.tsx').read_text(); assert 'rowVersion: original.rowVersion' in popup and 'departmentBinding' in popup and 'emptyDepartment' in popup
assert '--department-pilot' in (root/'tests/CodeGenerator.Rebuild.Phase01/Program.cs').read_text()
print('PASS source wiring for explicit null defaults, version propagation, typed CRUD and existing popup; native build pending')
