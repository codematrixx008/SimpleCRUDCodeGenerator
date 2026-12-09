"""Focused B02 static/independent geometry oracle. Actual C# rendering remains a native fixture gate."""
from pathlib import Path
import json, re, hashlib
root=Path(__file__).resolve().parents[1]
server=root/'Server'; fresh=server/'CodeGeneration'; templates=server/'Templates/StandardCrud/React'
builder=(fresh/'TokenBuilders/DetailFormTokenBuilder.cs').read_text()
flow=(fresh/'TokenBuilders/GroupedFormLayout.cs').read_text()
engine=(fresh/'Engine/ModuleCodeGenerator.cs').read_text() + (Path(__file__).resolve().parents[1]/'Server/ChangeManagement/Review/WorkspaceGenerationPreview.cs').read_text()
# Old exact-CSS layout contract is superseded by FLP-V1.
assert 'GroupedFormLayout.Plan' in builder and 'AppendGrid' in builder
assert 'bodyClassName=\"app-section-fields\"' in builder.replace('\\"', '"')
assert 'appSectionId={{{section.SectionId}}} layoutId={{{section.LayoutId}}}' in builder # component placement input only
assert all('layoutId=' not in line for line in builder.splitlines() if 'sectionId={Literal(section.Name)}' in line and 'title=' not in line)
for name in ['SectionList','DeclaredSectionList','AuthoredPhoneSection','AuthoredAddressSection']:
    text=(templates/(name+'.sbn')).read_text()
    assert 'layoutId=' not in text and 'data-app-layout-id=' not in text and 'applicationMetadata' not in text
assert '__layoutId:props.layoutId' in (templates/'SectionList.sbn').read_text()
assert 'props.layoutId}:${props.parentId}' in (templates/'SectionList.sbn').read_text()
for name in ['DetailForm','SectionCrudForm']:
    text=(templates/(name+'.sbn')).read_text(); assert '{{ detail_form_sections }}' in text and 'detail_form_styles' not in text
validator=(server/'ChangeManagement/Review/TargetFrameworkContractValidator.cs').read_text()
assert 'TargetFrameworkContractValidator.Validate' in engine and 'retired runtime metadata is not supported' in engine
assert all(x in validator for x in ('layout/BsPageColumns','Layout + ".tsx"','Layout + ".css"','app-form.css','FRESH_FRAMEWORK_REVISION'))
assert 'data-app-layout-id=' not in (fresh/'TokenBuilders/SectionGridTokenBuilder.cs').read_text()
print('PASS retained AR03 component binding and framework reference guards; see FLP tests for new pattern policy.')
