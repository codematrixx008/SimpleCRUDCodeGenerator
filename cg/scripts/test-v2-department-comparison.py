"""Offline comparison pins, actual latest SQL field mapping, and source-flow guards.
Does not execute C# or SQL Server.
"""
import hashlib
import json
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / 'baseline/dec01/SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip'
PREFIX = 'BTS_Office_Employee/'
reader = (ROOT / 'Server/ChangeManagement/Comparison/BaselineSourceReader.cs').read_text()
service = (ROOT / 'Server/Compatibility/Generation/Services/ProjectGenerationService.cs').read_text()
expected = re.search(r'Dec01ReferenceHash = "([0-9a-f]{64})"', reader).group(1)
assert hashlib.sha256(ARCHIVE.read_bytes()).hexdigest() == expected
with zipfile.ZipFile(ARCHIVE) as z:
    assert z.testzip() is None
    def read(path):
        return z.read(PREFIX + path).decode('utf-8-sig')
    for relative, fixture in [('client/src/modules/departments/config/department.schema.ts','department.schema.reference.ts'),
                              ('client/src/modules/departments/form/DepartmentDetailForm.tsx','DepartmentDetailForm.reference.tsx'),
                              ('client/src/modules/departments/model/DepartmentModel.ts','DepartmentModel.reference.ts'),
                              ('client/src/modules/departments/pages/DepartmentList.tsx','DepartmentList.reference.tsx')]:
        assert relative.removeprefix('client/src/modules/departments/') in (ROOT/'Server/Compatibility/Generation/Services/Dec01DepartmentReactReview.cs').read_text()
        assert 'Dec01DepartmentReactReview.AllowsPath(relativePath)' in reader
        assert read(relative) == (ROOT/'tests/fixtures/dec01-department'/fixture).read_bytes().decode('utf-8-sig')
    ddl = read('database/Tables/011_Department.sql')
    sp = read('database/StoredProcedures/usp_AppColumnMetadata_Get.sql')
    for field in ['core','extension','physical','MetadataJson','version','rows']:
        assert field in sp
    assert 'RowVersion  ROWVERSION' in ddl
    snapshot = json.loads((ROOT/'tests/fixtures/dec01-department/department.snapshot.json').read_text())
    expected_types = {'Id':'INT','Name':'NVARCHAR(150)','Code':'NVARCHAR(30)','CityName':'NVARCHAR(150)','IsActive':'BIT','CreatedUtc':'DATETIME2(3)','Category':'NVARCHAR(30)'}
    logical = {'INT':'integer','NVARCHAR(150)':'text','NVARCHAR(30)':'text','BIT':'boolean','DATETIME2(3)':'datetime'}
    for col in snapshot['Columns']:
        name = col['ColumnName']; sql_type = expected_types[name]
        assert re.search(r'^\s*'+name+r'\s+'+re.escape(sql_type)+r'\s+', ddl, re.M), name
        assert col['DataType'] == logical[sql_type], name
    assert len(snapshot['Columns']) == 7
    assert 'IDENTITY(1,1)' in ddl and 'PRIMARY KEY' in ddl
# Review-only path uses planned original path (not renamed destination); unchanged workspace gate.
preview = service.split('public async Task<RenderedArtifact> PreviewSingleAsync',1)[1].split('public Task<ProjectGenerationResult> ExecuteAsync',1)[0]
assert 'ExecuteAsync(' in preview and 'ReadDec01DepartmentPreview(originalPath)' in preview
assert 'Artifact.OriginalRelativePath' in preview and 'DEC01_DEPARTMENT_PREVIEW_ONLY' in preview
assert 'ReadDec01DepartmentPreview' not in service.split('public Task<ProjectGenerationResult> ExecuteAsync',1)[1]
workspace = (ROOT/'Server/CodeGeneration/Adapters/WorkspaceGenerationSource.cs').read_text()
assert 'IsHrmsBase' in workspace and 'SkeletonOnly' in workspace
print('PASS: Dec01 archive and four comparison fixtures exact; seven Department physical/logical types verified; standalone preview source guards; no full-module workspace cutover.')
print('NOTE: physical contract is source-derived; SQL verification utility requires a live isolated database.')
