"""Phase 05B static contract checks. Does not render C# or execute SQL."""
from pathlib import Path
import re
r=Path(__file__).resolve().parents[1]
from reference_roots import reference_root
s=r/'Server'; cg=s/'CodeGeneration'; base=reference_root() / 'database'
source=(cg/'Output/CommittedMetadataSql.cs').read_text()
engine=(cg/'Engine/ModuleCodeGenerator.cs').read_text() + (Path(__file__).resolve().parents[1]/'Server/ChangeManagement/Review/WorkspaceGenerationPreview.cs').read_text()
writer=(s/'Designer/Persistence/DesignerGridWriter.cs').read_text()
reader=(cg/'Metadata/GenerationMetadataReader.cs').read_text()
ui=(r/'src/components/generation/FreshModelPreviewDialog.tsx').read_text()
expected={'AppPages','AppGrids','AppGridSources','AppGridColumns','AppTabs','AppSections','AppLayoutMappings','AppLayoutProperties','ToolbarActions'}
assert set(re.findall(r'InsertOrVerify\("(\w+)"',source))==expected
# R04 validates pre-existing specialized grids as prerequisites. Keep ordinary
# insert-or-verify coverage and assert the specialized branch never inserts.
assert set(re.findall(r'RequireRow\("(\w+)"',source))=={'AppTables','AppColumns','AppGrids','AppGridSources','AppGridColumns'}
specialized=source[source.index('if (grid.ExecutionMode == "Specialized")'):source.index('InsertOrVerify("AppGrids"')]
assert 'continue;' in specialized and 'InsertOrVerify(' not in specialized
assert all(f'RequireRow("{name}"' in specialized for name in ('AppGrids','AppGridSources','AppGridColumns'))
assert 'Select("AppColumnProperties"' in source
assert not re.search(r'\b(?:CREATE|ALTER|DROP)\s+(?:TABLE|PROCEDURE)|UPDATE dbo\.|DELETE FROM dbo\.',source,re.I)
assert 'SqlLiteralSerializer.Text' in source and 'CONVERT(varbinary(max)' in source
assert all(t in source for t in ['@@TRANCOUNT','DB_ID() <= 4','sys.sp_getapplock','PTSOfficeEmployee.ApplicationMetadata','UPDLOCK, HOLDLOCK','SET XACT_ABORT ON','ROLLBACK TRANSACTION','Conflicting existing','Existing grid metadata is incomplete','SchemaVersion'])
assert source.index('InsertOrVerify("AppPages"')<source.index('InsertOrVerify("AppGrids"')<source.index('InsertOrVerify("AppGridSources"')<source.index('InsertOrVerify("AppTabs"')<source.index('InsertOrVerify("AppLayoutMappings"')<source.index('InsertOrVerify("AppLayoutProperties"')
assert 'DesignerHierarchyWriter.Depth' in source and 'OrderBy' in source
assert 'SqlReviewSourceValidator.Validate(path, content, ct)' in source
assert '"SQL01"' in source and 'database/Review/GeneratedMetadata/page-' in source
assert 'individual.Concat(shared.Files).Concat(sql.Files)' in engine and 'individual.Concat(sql.Files)' in engine
assert 'ComposeMetadataSql(snapshot, model, ct)' in engine and 'STALE_METADATA' in engine and 'false, decisions, fingerprint' in engine
assert 'metadata SQL preview' in ui and "file.templateId === 'SQL01'" in ui and 'Never executed by Generate or Apply' in ui
assert 'DesignerReadRepository.ReadCommittedMetadataAsync' in reader
assert 'old.SchemaVersion + 1' in writer and 'INSERT dbo.AppGridColumns' in writer and 'INSERT dbo.AppGridSources' in writer
for n in ('005_GridMetadata.sql','009_ApplicationHierarchy.sql','007_ToolbarActions.sql'):
    assert (base/'SeedData'/n).is_file()
sp=(base/'StoredProcedures/001_USP_Grid_ExecuteCore.sql').read_text()
assert '@GridId BETWEEN 1010 AND 1015 OR @GridId BETWEEN 1042 AND 1999' in sp
assert 'Export registration is not enabled for this GridId' in sp
assert 'FROM dbo.AppGrids' in sp and 'FROM dbo.AppGridSources' in sp
# All explicit insert fields are present in real target or approved Designer extension; compare case insensitively.
files={'AppPages':'025_AppPages','AppGrids':'021_AppGrids','AppGridSources':'AppGridSources','AppGridColumns':'AppGridColumns','AppTabs':'046_AppTabs','AppSections':'045_AppSections','AppLayoutMappings':'AppLayoutMappings','ToolbarActions':'ToolbarActions'}
rows=re.findall(r'InsertOrVerify\("(\w+)",\s*[^\n]*?,\s*"([\w ]+)",\s*"([\w ]+)"(?:,\s*"([\w ]+)")?\);',source)
assert len(rows)==9, rows
for table,keys,fields,extra in rows:
    if table=='AppLayoutProperties': ddl=(r/'database/58_Designer_Layout_Extensions.sql').read_text()
    else: ddl=(base/'Tables'/f'{files[table]}.sql').read_text()
    for field in (keys+' '+fields+' '+extra).split(): assert re.search(r'\b'+field+r'\b',ddl,re.I),(table,field)
print('PASS Phase 05B static integration, 9 allowed insert tables, registered-column prerequisites, FK order, transaction/lock, conflict and GridId cache guards, SQL01 preview wiring and AR02 reference definitions.')
print('NOT EXECUTED: actual C# SQL renderer, native SQL batch compile, database deployment, concurrency or browser.')
