"""Static wiring checks; not C# compilation, execution or semantic verification."""
from pathlib import Path
import json,re
root=Path(__file__).resolve().parents[1]
read=lambda f:(root/f).read_text()
review=read('Server/Compatibility/Generation/Services/Dec01DepartmentBackendReview.cs')
services=read('Server/Compatibility/Generation/Services/ProjectGenerationService.cs')
mod=read('Server/Compatibility/Generation/Services/ModuleArtifactService.cs')
controller=read('Server/CodeGeneration/Api/GenerationController.cs')
client=read('src/api/generationApi.ts')
sql=read('Server/Compatibility/Generation/Services/SqlGenerationService.cs')
allowed=dict(re.findall(r'\["(CSharp\w+)"\] = "([^"]+)"',review));assert len(allowed)==11
assert 'DepartmentOptionsRequest' not in '\n'.join(allowed.values())
for route in ['backend','table']:
 assert f'[HttpPost("dec01-department-{route}/preview")]' in controller
 assert f'/generation/dec01-department-{route}/preview' in client
assert mod.count('Dec01DepartmentBackendReview.ValidateEntries(entries)')==2
assert mod.count('Dec01DepartmentBackendReview.TemplateKey(entry)')==2
assert mod.count('Dec01DepartmentBackendReview.AllowsEntry(a)')==2
assert mod.count('dec01BackendReview || standard is not null ? Array.Empty<bool>() : new[] { false, true }')==2
assert 'renderer.Render(descriptor.TemplateKey!' in mod
backend=services.split('PreviewDec01DepartmentBackendAsync')[1].split('public async Task<RenderedArtifact> PreviewDec01DepartmentTableAsync')[0]
assert 'registration.DetailTabId' in backend and 'Dec01DepartmentBackendReview.ArtifactTypes()' in backend and 'request.ExpectedRevision' in backend and 'IncludeRelocationDependencies: false' in backend and 'dec01BackendReview: true' in backend
assert 'Dec01DepartmentBackendReview.Compare' in backend
assert 'dec01BackendReview: true' not in '\n'.join(p.read_text() for p in (root/'Server/Projects').rglob('*.cs'))
table=sql.split('PreviewDec01DepartmentTable(')[1].split('public sealed record PreparedSqlModule')[0]
assert 'resolver.Resolve' in table and 'renderer.RenderTable' in table and 'ValidateSql' in table and 'Tokens(content).SequenceEqual' in table
assert 'SqlMetadataDeployment' not in table and 'ValidateSharedCapabilities' not in table
assert 'DEC01_SQL_TABLE_REVIEW_ONLY' in table
print('PASS source wiring: scoped preview entry points, matching preflight/render, retired dependency excluded, no shared registrations, no workspace/SQL deployment opt-in.')
