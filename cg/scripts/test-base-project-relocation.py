"""Focused source/inventory test, not .NET or live initialization acceptance."""
from pathlib import Path
import hashlib, json, re, xml.etree.ElementTree as ET
root = Path(__file__).resolve().parents[1]
base = root/'BaseProject'; server = root/'Server'; manifest = base/'base-project-manifest.json'
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
m = json.loads(manifest.read_text())
assert m['baseProjectContract']=='SmartOffice-BaseProject-v1' and m['baseProjectVersion']=='AR03'
files = {p.relative_to(base).as_posix(): p for p in base.rglob('*') if p.is_file() and p != manifest}
assert len(files)==m['fileCount']==1870 and set(files)=={e['relativePath'] for e in m['files']}
assert all(sha(files[e['relativePath']])==e['sha256'] and files[e['relativePath']].stat().st_size==e['sizeBytes'] for e in m['files'])
assert (base/'database/Utilities/Combined_Setup.sql').is_file()
assert not (server/'Templates/SmartOffice/Reference/HRMS-AR02').exists()
provider = (server/'Workspace/Services/BaseProjectProvider.cs').read_text()
assert sha(manifest) in provider and 'Path.Combine(root, "..", "BaseProject")' in provider and 'Path.Combine(root, "BaseProject")' in provider
assert m['sourceArchiveSha256'] in provider and 'inventory.BaseProjectContract != Contract' in provider
assert 'Path.Combine(source, "base-project-manifest.json")' in provider
assert not (server/'Projects/Ar02Baseline.cs').exists()
project = ET.parse(server/'CodeGenerator.Api.csproj')
item = next(x for x in project.iter('Content') if x.get('Include')=='../BaseProject/**/*')
assert item.get('Link') == 'BaseProject/%(RecursiveDir)%(Filename)%(Extension)'
assert item.get('TargetPath') == item.get('Link')
assert item.get('CopyToOutputDirectory') == item.get('CopyToPublishDirectory') == 'PreserveNewest'
assert not any('BaseProject' in (x.get('Include') or '') for x in project.iter('Compile'))
contracts = (server/'Workspace/Contracts/WorkspaceContracts.cs').read_text()
assert 'value is BaseProject or LegacyAr02' in contracts
assert 'SmartOffice-HRMS-AR02-20261202' in contracts
assert 'Mode == "New" ? WorkspaceTargetContract.BaseProject' in (server/'Workspace/Services/LocalWorkspaceSetupService.cs').read_text()
assert 'skeleton.PlanBaseProject' in (server/'CodeGeneration/Adapters/WorkspaceGenerationSource.cs').read_text()
assert 'BaseProjectProvider.SourceRoot(serverRoot)' in (server/'ChangeManagement/Review/WorkspaceGenerationPreview.cs').read_text()
paths = (server/'Workspace/Services/WorkspacePathValidator.cs').read_text()
assert 'IsWithin(root, generator)' in paths and 'IsWithin(generator, root)' in paths
assert 'WORKSPACE_PROTECTED' in paths
assert 'BaseProjectProvider.ReadVerifiedSnapshot' in (server/'Workspace/Services/ProjectSkeletonProvider.cs').read_text()
assert 'FreshAR02' in (server/'ChangeManagement/Review/FreshWorkspacePolicy.cs').read_text()
assert 'SmartOffice-BaseProject-v1' in (root/'src/models/generation/Workspace.ts').read_text()
print('PASS: 1870 BaseProject source hashes, version/contract, root SQL path, relocated provider, build/publish asset mapping, external target guard, legacy compatibility and initialization wiring (source checks only).')
