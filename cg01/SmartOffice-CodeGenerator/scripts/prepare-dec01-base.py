#!/usr/bin/env python3
"""Prepare a review-only Base inventory from the immutable Dec 01 reference.

Never changes the active Skeleton, the installed target, or the reference archive.
The dependency scan is a conservative lexical triage, not a compiler/linker.
"""
import csv
import hashlib
import json
import re
import zipfile
from collections import Counter
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / 'baseline/dec01/SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip'
DOCS = ROOT / 'docs/dec01'
PREFIX = 'BTS_Office_Employee/'
CLIENT = 'client/src/modules/'
SERVER = 'server/ptsOffice.Api/Modules/'
BUSINESS = {'departments', 'skills', 'employee', 'phonenumbers'}
STATIC_CLIENT = {'addresses','appchoices','appchoicesgroups','applicationlogs','cities','countries','documents','mynotifications','notes','notificationmanagement','roles','states','users'}
STATIC_SERVER = {'addresses','appchoices','appchoicesgroups','applicationlogs','auth','cities','countries','diagnostics','documents','dropdownoptions','entitytypes','exports','grids','notes','notifications','roles','settings','states','toolbar','users'}
SHARED = {
    'client/packages/grid-query-core/src/application-grid-ids.mjs',
    'client/packages/grid-query-core/src/application-grid-ids.d.mts',
    'client/src/app/providers/AppOptionActions.tsx',
    'client/src/app/metadata/applicationMetadata.json',
    'server/ptsOffice.Api/Program.cs',
    'database/Utilities/Combined_Setup.sql',
    'database/Utilities/BuildSequence.json',
}
BUSINESS_DDL = {'database/Tables/011_Department.sql', 'database/Tables/051_Employee.sql', 'database/Tables/Skill.sql', 'database/Tables/Phones.sql'}
# Broad matches are deliberately only a hold signal, never authorization to write.
BUSINESS_TOKEN = re.compile(r'\b(?:Departments?|Employees?|Skills?|PhoneNumbers?|Phones|DepartmentId|EmployeeId|SkillId|PhoneId|employee-detail|department-detail|skill-detail)\b|\b(?:Department|Employee|Skill|PhoneNumber)(?=[A-Z_])|(?:DEPARTMENT|EMPLOYEE|SKILL|PHONE)_', re.I)
TEXT_EXT = {'.cs','.ts','.tsx','.js','.mjs','.cjs','.mts','.json','.sql','.csproj','.slnx','.md','.html','.css','.xml','.resx','.yml','.yaml','.bat','.ps1'}

def sha(data):
    return hashlib.sha256(data).hexdigest()

def classify(path, data):
    low = path.lower()
    if (low.startswith(('docs/','client/tests/','server/tests/','server/tools/','database/verification/','scripts/','client/src/dev/')) or low in {'readme.md','agents.md'}):
        return 'Evidence', 'Exclude from Base', 'Documentation, verification, tooling or development-only source', ''
    if (path in SHARED or low.startswith(('client/src/app/config/','client/src/app/i18n/locales/','server/ptsoffice.api/resources/localization/','database/seeddata/','database/utilities/'))):
        return 'A/B + C', 'Shared Registration', 'Shared application assembly/metadata/configuration; review exact entries, preserve whole source until then', ''
    module = None
    side = ''
    for prefix, static in ((CLIENT, STATIC_CLIENT), (SERVER, STATIC_SERVER)):
        if low.startswith(prefix.lower()):
            module = path[len(prefix):].split('/')[0].lower()
            side = prefix
            if module == 'employees': module = 'employee'
            if module in BUSINESS:
                if module == 'departments':
                    if re.search(r'WriteRules\.cs$|ManagePopup\.tsx$|SearchPopup\.tsx$', path):
                        return 'D/C', 'Developer Protected', 'Department custom/lookup behavior: review contract before regeneration', module
                    return 'C', 'Generate', 'Department reference artifact; template and ownership review required before Apply', module
                if side == CLIENT and ('.schema.ts' in path or '/form/' in path):
                    return 'C', 'Generate', 'Later regular schema/form capability; preserve existing authored sections until reviewed', module
                return 'C/D', 'Developer Protected', 'Later business module; protect custom logic and existing integrations', module
            if module not in static:
                return 'Unresolved', 'Developer Protected', 'Unrecognized module, default deny', module
            break
    if path in BUSINESS_DDL:
        return 'C', 'Generate', 'Reviewed fresh SQL artifact candidate; never migrate installed database automatically', ''
    if low.startswith(('database/triggers/','database/storedprocedures/','database/views/','database/sequences/','database/functions/','database/tablefunctions/','database/tables/')) or low.startswith(('client/','server/')):
        category = 'B' if module else 'A'
        text = data.decode('utf-8-sig', errors='replace') if PurePosixPath(path).suffix.lower() in TEXT_EXT else ''
        matches = sorted({m.group(0) for m in BUSINESS_TOKEN.finditer(text)}, key=str.casefold)
        if matches:
            return category + '/C', 'Developer Protected', 'Potential generated-module dependency: ' + ', '.join(matches[:12]), module or ''
        # Runtime configuration remains protected rather than distributing secrets/settings.
        if re.search(r'(^|/)(?:\.env(?:\..*)?|appsettings(?:\..*)?\.json|launchSettings\.json)$', path, re.I):
            return category, 'Developer Protected', 'Environment-specific configuration: preserve and review for new target', module or ''
        return category, 'Static Copy', 'Candidate byte-for-byte reuse; final dependency closure still required', module or ''
    return 'Unresolved', 'Developer Protected', 'Unclassified path: default deny', module or ''

def main():
    DOCS.mkdir(parents=True,exist_ok=True)
    rows=[]; manifest=[]; seen=set()
    candidate = ROOT / 'baseline/dec01/SkeletonCandidate.zip'
    with zipfile.ZipFile(ARCHIVE) as source, zipfile.ZipFile(candidate, 'w', compression=zipfile.ZIP_DEFLATED) as out:
        assert source.testzip() is None
        for info in sorted(source.infolist(), key=lambda e:e.filename):
            if info.is_dir(): continue
            assert info.filename.startswith(PREFIX)
            path=info.filename[len(PREFIX):]
            assert path and not any(x in ('','.','..') for x in path.split('/')) and '\\' not in path and path.casefold() not in seen
            assert (info.external_attr >> 16 & 0o170000) != 0o120000
            seen.add(path.casefold())
            data=source.read(info); digest=sha(data)
            category, action, reason, module=classify(path,data)
            staged = action == 'Static Copy'
            rows.append({'ReferencePath':path,'SHA256':digest,'Bytes':len(data),'Category':category,'Action':action,'Module':module,'DestinationPath':path if action!='Exclude from Base' else '', 'StagedCandidate':str(staged).lower(),'ReviewReason':reason,'ProductionWriteApproved':'false'})
            if staged:
                out.writestr('files/'+path,data)
                manifest.append({'relativePath':path,'sha256':digest,'sizeBytes':len(data),'binary':PurePosixPath(path).suffix.lower() not in TEXT_EXT,'provenance':'Reference20261201Candidate','originalSha256':digest})
        out.writestr('manifest.json',json.dumps({'version':1,'targetContract':'SmartOffice-20261201-CANDIDATE-NOT-ACTIVE','files':manifest},indent=2)+'\n')
    with (DOCS/'Base_Project_File_Mapping_Register.csv').open('w',newline='',encoding='utf-8') as f:
        writer=csv.DictWriter(f,fieldnames=rows[0].keys());writer.writeheader();writer.writerows(rows)
    with zipfile.ZipFile(candidate) as z:
        assert z.testzip() is None
        assert len(z.namelist())==len(manifest)+1
        for m in manifest: assert sha(z.read('files/'+m['relativePath']))==m['sha256']
    counts=Counter(x['Action'] for x in rows)
    summary={'referenceArchiveSHA256':sha(ARCHIVE.read_bytes()),'files':len(rows),'actions':dict(counts),'stagedFiles':len(manifest),'candidateArchiveSHA256':sha(candidate.read_bytes()),'activeSkeletonChanged':False,'productionOwnershipEnforced':False,'reviewMethod':'Path classification + conservative lexical business dependency scan; candidate is not a runnable Base.'}
    (DOCS/'Base_Inventory_Summary.json').write_text(json.dumps(summary,indent=2)+'\n')
    print(json.dumps(summary,indent=2))

if __name__=='__main__': main()
