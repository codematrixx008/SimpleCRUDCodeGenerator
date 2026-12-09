#!/usr/bin/env python3
"""Inventory the exact Department artifact drift; no production write authorization."""
import csv, hashlib, json, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT/'docs/dec01'
PREFIX = 'BTS_Office_Employee/'
PACK = ROOT/'Server/Templates/SmartOffice'

def load_archive(path):
    with zipfile.ZipFile(path) as z:
        return {n[len(PREFIX):]:hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist() if n.startswith(PREFIX) and not n.endswith('/')}

old = load_archive(ROOT/'baseline/SmartOffice_Latest_20261130.zip')
new = load_archive(ROOT/'baseline/dec01/SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip')
rows = list(csv.DictReader((DOCS/'Base_Project_File_Mapping_Register.csv').open()))
actions = {r['ReferencePath']:r['Action'] for r in rows}
registry = {x['relativePath']: (x['artifactType'], x['templateKey']) for x in json.loads((PACK/'Configuration/module-artifacts.json').read_text())['artifacts'] if x['moduleId']=='departments'}
base = 'client/src/modules/departments/'
registry.update({base+'config/department.schema.ts':('FormSchema','react.form-schema'), base+'form/DepartmentDetailForm.tsx':('FormTsx','react.form-tsx'), base+'model/DepartmentModel.ts':('TypeScriptModel','react.typescript-model'), base+'pages/DepartmentList.tsx':('ReactList','react.list-page'), base+'pages/DepartmentDetail.tsx':('ReactDetail','react.detail-page')})
def is_department(p): return p.startswith((base,'server/ptsOffice.Api/Modules/Departments/')) or p=='database/Tables/011_Department.sql'
paths = sorted({p for p in set(old)|set(new)|set(registry) if is_department(p)})
result=[]
for p in paths:
    artifact,template = registry.get(p,('',''))
    diff = 'Unchanged' if old.get(p)==new.get(p) else 'Added' if p not in old else 'Removed' if p not in new else 'Modified'
    action = actions.get(p,'Do not emit — obsolete reference path')
    status = 'Review pending'
    if p==base+'config/department.schema.ts':status='Source reviewed; offline field parity; native generation pending'
    if p==base+'form/DepartmentDetailForm.tsx':status='Source updated; offline form oracle passed; native generation pending'
    if p not in new:status='Do not generate against Dec01; old registry retained until coordinated cutover'
    if p in new and not template:status='No reviewed template mapping; preserve existing source'
    result.append({'RelativePath':p,'Change':diff,'PreviousSHA256':old.get(p,''),'Dec01SHA256':new.get(p,''),'ProposedAction':action,'ExistingArtifactType':artifact,'ExistingTemplateKey':template,'ImplementationStatus':status,'ProductionWriteApproved':'false'})
with (DOCS/'Department_Artifact_Mapping.csv').open('w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=result[0].keys());w.writeheader();w.writerows(result)
with (DOCS/'Shared_Registration_Review.csv').open('w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=['RelativePath','Change','PreviousSHA256','Dec01SHA256','Action','Status']);w.writeheader()
    for r in rows:
        if r['Action']!='Shared Registration':continue
        p=r['ReferencePath'];w.writerow({'RelativePath':p,'Change':'Added' if p not in old else 'Unchanged' if old[p]==new[p] else 'Modified','PreviousSHA256':old.get(p,''),'Dec01SHA256':new[p],'Action':'Preserve whole file until exact region reviewed','Status':'No production merge authorized'})
print('Department module-local Dec01 files:',sum(p.startswith(base) for p in new),sum(p.startswith('server/ptsOffice.Api/Modules/Departments/') for p in new))
print('Department artifact mapping rows including removed paths and DDL:',len(result))
print('Removed registered paths:',[r['RelativePath'] for r in result if r['Change']=='Removed' and r['ExistingTemplateKey']])
