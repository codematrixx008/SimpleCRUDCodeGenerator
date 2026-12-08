"""Independent source wiring checks. No .NET or full Vite execution is implied."""
from pathlib import Path
import json,re,xml.etree.ElementTree as ET
root=Path(__file__).resolve().parents[1]
read=lambda path:(root/path).read_text()
provider=read('Server/Workspace/Services/BaseProjectProvider.cs')
paths=read('Server/Workspace/Services/WorkspacePathValidator.cs')
service=read('Server/Workspace/Bootstrap/BootstrapLifecycleService.cs')
preview=read('Server/ChangeManagement/Review/WorkspaceGenerationPreview.cs')
validator=read('Server/ChangeManagement/Review/TargetFrameworkContractValidator.cs')
assert json.loads(read('Server/appsettings.json'))['Workspaces']['BootstrapSourceRoot']==''
assert 'BaseProjectProvider.SourceRoot' not in '\n'.join(p.read_text() for p in (root/'Server').rglob('*.cs'))
assert 'Path.GetFullPath(sourceRoot)' in provider and 'BASE_PROJECT_CHANGED' in provider
assert 'SourceRoot' not in provider.replace('sourceRoot','')
assert 'WorkspacePathResolver.Resolve(configuration, environment, "BootstrapSourceRoot", "../BootstrapSource")' in paths and 'BOOTSTRAP_SOURCE_MISSING' in paths
candidate=paths.split('internal string CandidateRoot',1)[1].split('private string? ConfiguredBootstrapRoot',1)[0]
assert 'RequireBootstrapSourceRoot' not in candidate and 'Overlaps(root, source)' in candidate
assert 'store.List().Any(w => Overlaps(source, w.RootPath))' in paths
assert service.count('paths.RequireBootstrapSourceRoot(')==5
assert 'source != review.View.SourceRoot' in service and service.index('var plan = BootstrapCopyPlan.Prepare(workspace, source, limits, ct);')<service.index('operations.Create(plan, request.OperationId')
assert 'operation.Files.SequenceEqual(plan.Files.Select' in service
assert 'BaseProjectProvider' not in preview and 'TargetFrameworkContractValidator.Validate' in preview
assert 'BaseProjectProvider' not in validator and 'sources.Read(workspace, path)' in validator
assert 'hashes[dependency.Key] = dependency.Value' in preview and 'Host = hashes' in preview and 'STALE_HOST' in preview
assert 'FRESH_FRAMEWORK_REVISION' in validator and 'unsupported collapse setting' in validator and 'unsupported action-visibility setting' in validator
assert not re.search(r'File\.(?:Write|Copy|Delete)|Directory\.(?:Create|Move|Delete)', validator)
project=ET.parse(root/'Server/CodeGenerator.Api.csproj')
assert not any('BaseProject' in str(x.attrib) for x in project.iter())
assert any('Templates/' in str(x.attrib) for x in project.iter())
assert 'if (args.Contains("--bpe-independent"' in read('tests/CodeGenerator.Generation.Tests/Program.cs')
assert '--fixture-independent' in read('tests/CodeGenerator.Rebuild.Phase01/Program.cs')
print('PASS independent BPE source wiring: lazy resolved source, protected roots, verified review/recovery, target-only dependency validation, hashes retained, no bundled build content.')
