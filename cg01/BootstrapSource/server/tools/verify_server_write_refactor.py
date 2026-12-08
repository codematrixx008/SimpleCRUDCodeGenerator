#!/usr/bin/env python3
"""Source-only parity checks against the immutable Schema52 project ZIP.

This proves identical transplanted code snippets and unchanged HTTP route declarations;
it does not replace dotnet build or end-to-end behavioral tests.
"""
import argparse
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path

parser=argparse.ArgumentParser()
parser.add_argument('--baseline',required=True,type=Path,help='Original unmodified project ZIP')
parser.add_argument('--project',type=Path,default=Path(__file__).resolve().parents[1]/'ptsOffice.Api')
args=parser.parse_args()
base='BTS_Office_Employee/server/ptsOffice.Api/'
checks=[]
with zipfile.ZipFile(args.baseline) as zipfile_in:
    names=set(zipfile_in.namelist())
    def original(relative):
        path=base+relative
        if path not in names:raise AssertionError('Not found in baseline: '+path)
        return zipfile_in.read(path).decode('utf-8-sig').replace('\r\n','\n')
    def current(relative):return (args.project/relative).read_text('utf-8-sig')
    def check(value,message):
        if not value:raise AssertionError(message)
        checks.append(message)
    def method(text,header):
        check(text.count(header)==1,'Unique method: '+header.strip()[:90])
        start=text.index(header);brace=text.index('{',start);depth=0
        for index in range(brace,len(text)):
            if text[index]=='{':depth+=1
            elif text[index]=='}':
                depth-=1
                if not depth:return text[start:index+1]
        raise AssertionError('Unbalanced C# method: '+header)
    def normalize(method_text):
        return re.sub(r'\s+',' ',method_text).strip()

    check(hashlib.sha256(args.baseline.read_bytes()).hexdigest()==
        '0c49be06b084cefa39b19df92fc55b6741b65e8cacb65638814842d3b187454d',
        'Immutable exact Schema52 baseline SHA-256')
    for plural,singular in [('Countries','Country'),('States','State'),('Cities','City'),
                            ('Departments','Department'),('Skills','Skill'),('Roles','Role')]:
        source=original(f'Modules/{plural}/Data/{singular}Repository.cs')
        target=current(f'Modules/{plural}/Services/{singular}WriteParser.cs')
        header=f'    private static {singular}Write Parse(JsonElement input, {singular}Dto? current)'
        transplanted=method(source,header)
        new=method(target,header.replace('private static','internal static'))
        check(transplanted.replace('private static','internal static',1)==new,
              f'Exact {singular} JSON Parse body unchanged')
        field='    private static ApiProblem Field(string name, string detail)'
        check(source[source.index(field):source.index(field)+len(field)+125].splitlines()[0] ==
              target[target.index(field):target.index(field)+len(field)+125].splitlines()[0],
              f'{singular} field-error helper remains present')
        check(f'{singular}WriteParser.Parse(input, current)' in current(f'Modules/{plural}/Data/{singular}Repository.cs'),
              f'{singular} repository delegates parser at previous Save call')
    employee_old=original('Modules/Employees/Services/EmployeeDocument.cs')
    employee_new=current('Modules/Employees/Services/EmployeeWriteParser.cs')
    check(employee_old.replace('internal static class EmployeeDocument','internal static class EmployeeWriteParser') == employee_new,
          'Employee parser class renamed with exact same 35-field implementation')
    check('EmployeeWriteParser.Parse(input, id.HasValue)' in current('Modules/Employees/Data/EmployeeRepository.cs'),
          'Employee repository keeps same Parse call position')
    check(not (args.project/'Modules/Employees/Services/EmployeeDocument.cs').exists(),
          'No old EmployeeDocument file remains')

    rr_old=original('Infrastructure/RelatedRecords/RelatedRecordRepository.cs')
    rr_new=current('Infrastructure/RelatedRecords/RelatedRecordWriteParser.cs')
    h='    private static Dictionary<string, object?> ReadValues(RelatedRecordDefinition spec, JsonElement body, bool patch)'
    check(method(rr_old,h).replace('private static','internal static',1)==
          method(rr_new,h.replace('private static','internal static')),
          'Shared Phone/Address allowlisted input parser unchanged')

    notes_old=original('Modules/Notes/Controllers/NotesController.cs')
    notes_new=current('Modules/Notes/Services/NoteWriteParser.cs')
    h='    private static string Sanitize(string? html)'
    check(method(notes_old,h)==method(notes_new,h), 'Note rich-text sanitization body unchanged')
    note_validation=notes_old.split('            if (body.ValueKind != JsonValueKind.Object)',1)[1]
    note_validation=note_validation.split('            return MethodLogScope.Result<ActionResult<NoteRecord>>',1)[0]
    new_validation=notes_new.split('        if (body.ValueKind != JsonValueKind.Object)',1)[1]
    new_validation=new_validation.split('        return new NotePatch',1)[0]
    check(normalize(note_validation)==normalize(new_validation),
          'Note PATCH field-iteration validation copied unchanged')

    docs_old=original('Modules/Documents/Controllers/DocumentsController.cs')
    docs_new=current('Modules/Documents/Services/DocumentMetadataWriteParser.cs')
    doc_validation=docs_old.split('            if (body.ValueKind != JsonValueKind.Object)',1)[1]
    doc_validation=doc_validation.split('            return MethodLogScope.Result<ActionResult<DocumentRecord>>',1)[0]
    new_validation=docs_new.split('        if (body.ValueKind != JsonValueKind.Object)',1)[1]
    new_validation=new_validation.split('        return new DocumentPatch',1)[0]
    check(normalize(doc_validation)==normalize(new_validation),
          'Document metadata PATCH field iteration and supplied flag unchanged')

    user_old=original('Modules/Users/Controllers/UserRolesController.cs')
    user_new=current('Modules/Users/Services/UserRoleWriteParser.cs')
    h='    private static JsonElement Field(JsonElement input, string name)'
    check(method(user_old,h)==method(user_new,h),
          'UserRole exact-one-field gate transplanted unchanged')

    for plural,singular in [('AppChoices','AppChoice'),('AppChoicesGroups','AppChoiceGroup')]:
        old=original(f'Modules/{plural}/Data/{singular}Repository.cs')
        new=current(f'Modules/{plural}/Services/{singular}WriteValidator.cs')
        h='    private static void Validate('
        check(method(old,h).replace('private static','internal static',1)==
              method(new,h.replace('private static','internal static')),
              f'{singular} typed write validation unchanged')

    # Both SQL-origin controllers must be SQL-free. Check exact original SQL content.
    orig_translation=original('Modules/AppChoices/Controllers/AppChoiceTranslationsController.cs')
    repo_translation=current('Modules/AppChoices/Data/AppChoiceTranslationRepository.cs')
    sqlstart='        await using var db = connections.Create();'
    old_sql=orig_translation[orig_translation.index(sqlstart):]
    old_sql=old_sql[:old_sql.index('        return NoContent();')]
    check(normalize(old_sql)==normalize(repo_translation[repo_translation.index(sqlstart):repo_translation.index('        return true;')]
        .replace('return false;', 'return NotFound();')),
        'Translated-label SQL transaction (except HTTP status mapping) is unchanged')
    orig_language=original('Modules/Users/Controllers/UserLanguageController.cs')
    new_user_repo=current('Modules/Users/Data/UserRepository.cs')
    h='    private async Task<bool> IsActive(int userId, CancellationToken ct)'
    check(method(orig_language,h).replace('private async','public async',1)==
          method(new_user_repo,h.replace('private async','public async')),
          'User active-status query moved without SQL change')

    # Route signatures and attributes across all controllers, not only changed modules.
    controllers=sorted(name[len(base):] for name in names
                       if name.startswith(base+'Modules/') and name.endswith('Controller.cs'))
    route_pattern=re.compile(r'^\s*\[(?:Http(?:Get|Post|Put|Patch|Delete|Head|Options)|Route|Authorize|AllowAnonymous|ResponseCache|RequestSizeLimit|StreamDocumentUpload)\b[^\]]*\]',re.M)
    for rel in controllers:
        check(route_pattern.findall(original(rel))==route_pattern.findall(current(rel)),
              f'Endpoint attributes preserved: {rel}')
    check('builder.Services.AddScoped<AppChoiceTranslationRepository>();' in current('Program.cs'),
          'New translation repository registered in ASP.NET DI')

    # All untouched Controllers, Models, SQL/data scripts, UI and configuration remain as baseline.
    changed=[name[len(base):] for name in names if name.startswith(base) and name.endswith('.cs')
             and (not (args.project/name[len(base):]).exists() or original(name[len(base):])!=current(name[len(base):]))]
    approved={
      *[f'Modules/{p}/Data/{s}Repository.cs' for p,s in [('Countries','Country'),('States','State'),('Cities','City'),('Departments','Department'),('Skills','Skill'),('Roles','Role')]],
      'Modules/Employees/Data/EmployeeRepository.cs',
      'Modules/Employees/Services/EmployeeDocument.cs',
      'Program.cs',
      'Infrastructure/RelatedRecords/RelatedRecordRepository.cs',
      'Modules/Notes/Controllers/NotesController.cs',
      'Modules/Documents/Controllers/DocumentsController.cs',
      'Modules/Users/Controllers/UserRolesController.cs',
      'Modules/Users/Controllers/UserLanguageController.cs',
      'Modules/Users/Data/UserRepository.cs',
      'Modules/AppChoices/Controllers/AppChoiceTranslationsController.cs',
      'Modules/AppChoices/Data/AppChoiceRepository.cs',
      'Modules/AppChoicesGroups/Data/AppChoiceGroupRepository.cs',
    }
    check(set(changed)==approved, 'Existing modified C# file set is exactly the approved extraction set')
    check(current('Program.cs').replace('builder.Services.AddScoped<AppChoiceTranslationRepository>();\n','')==
          original('Program.cs'), 'Only DI registration added in Program.cs')

summary={'checks':len(checks),'status':'PASS: STATIC SOURCE ONLY','dotnetBuild':'NOT_RUN','sqlRegression':'NOT_RUN','httpRegression':'NOT_RUN'}
print(json.dumps(summary,indent=2))
