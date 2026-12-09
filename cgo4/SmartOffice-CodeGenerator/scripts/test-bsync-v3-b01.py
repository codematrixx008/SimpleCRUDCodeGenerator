"""AR03 reference and owner-preview compatibility checks (offline only)."""
from pathlib import Path
import json, hashlib, re
root = Path(__file__).resolve().parents[1]
from reference_roots import bootstrap_root
ref = bootstrap_root()
base = ref
manifest = json.loads((ref / 'base-project-manifest.json').read_text())
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
files = {p.relative_to(base).as_posix():p for p in base.rglob('*') if p.is_file() and p.name != "base-project-manifest.json"}
assert len(files) == manifest['fileCount'] == 1870
assert set(files) == {e['relativePath'] for e in manifest['files']}
assert all(sha(files[e['relativePath']]) == e['sha256'] and files[e['relativePath']].stat().st_size == e['sizeBytes'] for e in manifest['files'])
assert manifest['sourceRevision'] == 'AR03-20261204-RuntimeMerged' and manifest['staticCompatibilityOverlay']==[]
assert sha(ref / 'base-project-manifest.json') in (root/'Server/Workspace/Services/BaseProjectProvider.cs').read_text()
for name in ['app/metadata/applicationMetadata.json','app/metadata/applicationMetadata.ts','app/styles/employee-personal-layout.css']:
    assert not (base/'client/src'/name).exists()
helper = (base/'client/src/framework/gridById/UnavailableOwnerSectionGrid.tsx').read_text()
assert all(x in helper for x in ("Pick<BsSectionShellProps, 'appSectionId'>",'readOnly collapsible', 'readOnly', 'disabled toolbarActionIds', 'allowEdit={false}', 'allowExport={false}', 'rows={emptyRows}', "setAttribute('inert', '')"))
assert not re.search(r'\blayoutId=|applicationMetadata|getSectionMetadata',helper)
caller = (root/'Server/CodeGeneration/TokenBuilders/DetailFormTokenBuilder.cs').read_text()
line = next(l for l in caller.splitlines() if '<UnavailableOwnerSectionGrid gridId=' in l)
assert 'appSectionId' in line and 'layoutId=' not in line
assert 'sectionMutationVisibility=' in caller and 'savedParentId && Number.isInteger(savedParentId)' in caller
assert 'section.Collapsible ? ""' in caller and 'related.AllowAdd && related.AllowEdit && related.AllowDelete ? ""' in caller
preview=(root/'Server/ChangeManagement/Review/WorkspaceGenerationPreview.cs').read_text()
validator=(root/'Server/ChangeManagement/Review/TargetFrameworkContractValidator.cs').read_text()
assert 'TargetFrameworkContractValidator.Validate' in preview and 'unsupported collapse setting' in validator and 'unsupported action-visibility setting' in validator
assert 'collapsible?:' not in helper and 'sectionMutationVisibility?:' not in helper
for name in ['StandardCrud/React/AuthoredPhoneSection.sbn','StandardCrud/React/AuthoredAddressSection.sbn','StandardCrud/React/DeclaredSectionList.sbn','RelatedSections/PhoneNumbersSection.tsx','RelatedSections/PostalAddressesSection.tsx']:
    text = (root/'Server/Templates'/name).read_text()
    assert 'applicationMetadata' not in text and 'AppSectionIdentity' not in text
    if name.startswith("StandardCrud/"):
        assert "Pick<BsSectionShellProps, 'appSectionId'>" in text and "layoutId?: number" in text
        assert not re.search(r"\blayoutId=|data-app-layout-id=", text)
    else:  # historical renderers remain guarded by the archived baseline
        assert "Pick<BsSectionShellProps, 'appSectionId' | 'layoutId'>" in text
print('PASS AR03 reference hashes, retired file exclusions, unavailable owner contract and retired type imports; no native execution.')
