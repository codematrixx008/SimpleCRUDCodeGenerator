"""GLC source/data contracts and independent geometry oracle, not native C#/SQL execution."""
from pathlib import Path
import re
r=Path(__file__).resolve().parents[1]
def text(p):return (r/p).read_text()
# Layout contract superseded by FLP-V1; run test-flp-contract.py for it.
policy=text('Server/CodeGeneration/Metadata/GenerationReviewPolicy.cs'); preview=text('Server/ChangeManagement/Review/WorkspaceGenerationPreview.cs'); scope=text('Server/CodeGeneration/Metadata/GenerationOnlyScope.cs')
assert all(x in policy for x in ('D010','D053','D056','D057','D059','D060','D061','D062','WRITE_VALIDATION_REQUIRED','METADATA_REVIEW'))
assert preview.count('GenerationReviewPolicy.BlockingCode(note)')==2 and 'if (!focused)' in scope and 'Select only designs within the focused review scope' in scope
assert 'ProjectGenerationDependencies.Closure' in scope
print('PASS separate diagnostic codes, fail-closed acceptance and focused dependency scope wiring')
controller=next(r.glob('Server/**/LocalWorkspaceSetupController.cs')).read_text(); service=text('Server/Workspace/Services/WorkspaceService.cs')
assert 'CaptureOutputMetadataAsync(reader.ReadProjectAsync,ct)' in controller and '207 =>' in service and 'migrations 58, 59 and 61' in service
sql=text('database/64_GLC_OptionPolicy_Candidate.sql'); ids=re.findall(r'^\((\d+),N\x27',sql,re.M)
assert set(ids)==set(map(str,[83714,83725,83727,83728,83729,83730,83731,83732,83733]))
assert 'DECLARE @Apply bit=0' in sql and 'ELSE ROLLBACK TRANSACTION' in sql and 'p.ValidationSettingsJson IS NULL' in sql and 'is_not_trusted=0' in sql
assert not re.search(r'(?i)(?:DELETE|INSERT|UPDATE|ALTER TABLE)\s+(?:dbo\.)?(?:Employee|Addresses)\b',sql)
assert '83726' not in sql and '83720' not in sql
print('PASS SQL candidate scope (9 identities), rollback and conflicting-policy protection; no business-table writes')
