"""Source connectivity and independent inventory oracle. Does not execute C# or SQL."""
from pathlib import Path
import re
r=Path(__file__).resolve().parents[1]
def read(p): return (r/p).read_text()
cat=read('Server/CodeGeneration/Engine/TemplateCatalog.cs')
rows=re.findall(r'new\("([BR]\d+)",\s*"([^"]+)",\s*"([^"]+)"\)',cat)
page=set(re.findall(r'"(R\d+)"',cat.split('IsPageTemplate(string id) =>')[1].split(';')[0]))
assert len(rows)==23 and len(page)==8 and len({x[0] for x in rows}-page)==15
for n in (1,2,3):
    paths=[]
    for tid,_,path in rows:
        for i in range(n if tid in page else 1):
            entity='Department'+(str(i+1) if i else '')
            key=entity[0].lower()+entity[1:]
            p='client/src/modules/{{ module_key }}/ids/{{ entity_key }}.ts' if tid=='R01' else path
            p=p.replace('{{ module_key }}','department').replace('{{ server_module_namespace }}','Department').replace('{{ entity_name }}',entity).replace('{{ entity_key }}',key)
            paths.append(p.lower())
    assert len(paths)==15+8*n==len(set(paths))
    print(f'PASS independent planned path inventory: {n} page(s) -> {len(paths)} unique paths; not rendered source')
sql=read('database/65_MPM_ModuleIdentity_Proposal.sql')
assert all(x in sql for x in ('BEGIN TRANSACTION','ROLLBACK','FOREIGN KEY (CrudModuleID, PrimaryTableID)','WHERE IsDefault = 1 AND IsActive = 1','ISJSON(ContractSettingsJson)','rowversion'))
assert 'ON DELETE CASCADE' not in sql and 'INSERT dbo.AppCrudModules' not in sql
repo=read('Server/Designer/Persistence/DesignerRepository.cs')
assert repo.index('MetadataTransactionLock.AcquireAsync')<repo.index('CrudModuleMetadataRepository.ResolveAsync')<repo.index('DesignerHierarchyWriter.WriteAsync')<repo.index('DesignerReadbackVerifier.Verify')
assert 'registered page deletion requires' in repo
assert 'CrudModuleID=@CrudModuleID' in read('Server/Designer/Persistence/DesignerHierarchyWriter.cs')
assert read('Server/Designer/Persistence/DesignerReadRepository.cs').count('CrudModuleMetadataRepository.ReadBindingsAsync')==3
assert 'ModuleGenerationPlan.Build(registered)' in read('Server/CodeGeneration/Metadata/GenerationMetadataBuilder.cs')
assert 'MPM_SHARED_RENDERER_PENDING' in read('Server/Compatibility/Repositories/FormSchemaReadRepository.cs')
assert 'CrudModules = null' in read('Server/CodeGeneration/Metadata/GenerationMetadataReader.cs')
assert 'crudModules()' in read('src/components/inspector/editors/PageEditor.tsx')
print('PASS source wiring: additive schema, transactional save/readback, registry capture, canonical and compatibility guards, UI catalog')
