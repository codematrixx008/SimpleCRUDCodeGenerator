// Run without SQL to characterize pure write contracts. These checks supplement,
// not replace, the end-to-end database/HTTP regression gates documented in README.
using System.Reflection;
using System.Runtime.ExceptionServices;
using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Modules.Employees;

var successful = 0;
void Check(bool condition, string description)
{
    if (!condition) throw new InvalidOperationException($"FAIL: {description}");
    Console.WriteLine($"PASS: {description}");
    successful++;
}

object? Invoke(string className, string methodName, params object?[] parameters)
{
    var type = typeof(EmployeeDto).Assembly.GetType(className, throwOnError: true)!;
    var method = type.GetMethod(methodName, BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.Static)
        ?? throw new InvalidOperationException($"Missing parser method {className}.{methodName}");
    try { return method.Invoke(null, parameters); }
    catch (TargetInvocationException error) when (error.InnerException is not null)
    {
        ExceptionDispatchInfo.Capture(error.InnerException).Throw();
        throw;
    }
}

object? Parse(string type, string method, string body, params object?[] remaining)
{
    using var json = JsonDocument.Parse(body);
    return Invoke(type, method, new object?[] { json.RootElement }.Concat(remaining).ToArray());
}

void Reject(string name, int expectedStatus, string expectedMessage, Func<object?> action)
{
    try { _ = action(); }
    catch (ApiProblem problem)
    {
        Check(problem.Status == expectedStatus && problem.Message == expectedMessage,
            $"{name}: status {expectedStatus}, exact error message");
        return;
    }
    throw new InvalidOperationException($"FAIL: {name} was accepted");
}

const string countries = "ptsOffice.Api.Modules.Countries.CountryWriteParser";
const string states = "ptsOffice.Api.Modules.States.StateWriteParser";
const string cities = "ptsOffice.Api.Modules.Cities.CityWriteParser";
const string departments = "ptsOffice.Api.Modules.Departments.DepartmentWriteParser";
const string skills = "ptsOffice.Api.Modules.Skills.SkillWriteParser";
const string roles = "ptsOffice.Api.Modules.Roles.RoleWriteParser";
const string employee = "ptsOffice.Api.Modules.Employees.EmployeeWriteParser";
const string note = "ptsOffice.Api.Modules.Notes.NoteWriteParser";
const string document = "ptsOffice.Api.Modules.Documents.DocumentMetadataWriteParser";
const string userRoles = "ptsOffice.Api.Modules.Users.UserRoleWriteParser";
const string related = "ptsOffice.Api.Infrastructure.RelatedRecords.RelatedRecordWriteParser";
const string validRowVersion = "AQIDBAUGBwg="; // 8 bytes, sample only.

// Master catalog parsers: accepted input, PATCH defaults and exact failures.
var country = Parse(countries, "Parse", """{"isoCode":"in","name":" India "}""", (object?)null)!;
Check(country.GetType().GetProperty("IsoCode")!.GetValue(country)!.Equals("IN"), "Country normalizes ISO code");
Reject("Country field allowlist", 422, "Unexpected or duplicate field.",
    () => Parse(countries, "Parse", """{"isoCode":"IN","name":"India","x":1}""", (object?)null));
Reject("Country duplicate", 422, "Unexpected or duplicate field.",
    () => Parse(countries, "Parse", """{"isoCode":"IN","name":"India","name":"Bharat"}""", (object?)null));

Check(Parse(states, "Parse", """{"code":"MH","name":"Maharashtra","countryId":1}""", (object?)null) is not null,
    "State requires positive countryId");
Reject("State parent", 422, "Choose a valid parent.",
    () => Parse(states, "Parse", """{"code":"MH","name":"Maharashtra","countryId":0}""", (object?)null));
Check(Parse(cities, "Parse", """{"code":"NGP","name":"Nagpur","stateId":1}""", (object?)null) is not null,
    "City requires positive stateId");
Reject("City unknown", 422, "Unexpected or duplicate field.",
    () => Parse(cities, "Parse", """{"code":"NGP","name":"Nagpur","stateId":1,"isAdmin":true}""", (object?)null));
Check(Parse(departments, "Parse", """{"code":"IT","name":"IT","category":"support"}""", (object?)null) is not null,
    "Department category");
Reject("Department category", 422, "Choose a valid department category.",
    () => Parse(departments, "Parse", """{"code":"IT","name":"IT","category":"unknown"}""", (object?)null));
Check(Parse(skills, "Parse", """{"code":"CSharp","name":"C#","applicationAreas":["web","desktop"]}""", (object?)null) is not null,
    "Skill applicationAreas array");
Reject("Skill duplicate application area", 422, "Choose distinct valid application areas.",
    () => Parse(skills, "Parse", """{"code":"CSharp","name":"C#","applicationAreas":["web","web"]}""", (object?)null));
Check(Parse(roles, "Parse", """{"code":"ADMIN","name":"Admin"}""", (object?)null) is not null,
    "Role parser accepts Create");
Reject("Role unknown", 422, "Unexpected or duplicate field.",
    () => Parse(roles, "Parse", """{"code":"ADMIN","name":"Admin","permissionMask":7}""", (object?)null));

// Employee PATCH: omitted versus explicit null, allowlisted SQL identifiers.
var blank = (Dictionary<string, object?>)Parse(employee, "Parse", "{}", true)!;
Check(blank.Count == 0, "Employee PATCH omitted values remain absent");
var clear = (Dictionary<string, object?>)Parse(employee, "Parse", """{"birthDate":null}""", true)!;
Check(clear.Count == 1 && clear.ContainsKey("BirthDate") && clear["BirthDate"] is null,
    "Employee PATCH explicit allowed null remains present");
var skipVersion = (Dictionary<string, object?>)Parse(employee, "Parse", """{"rowVersion":"AQIDBAUGBwg="}""", true)!;
Check(skipVersion.Count == 0, "Employee rowVersion handled outside changes dictionary");
Reject("Employee unknown field", 422, "Correct the Employee fields.",
    () => Parse(employee, "Parse", """{"sqlColumn":"arbitrary"}""", true));
Reject("Employee invalid email", 422, "Correct the Employee fields.",
    () => Parse(employee, "Parse", """{"email":"not-an-email"}""", true));

// Phone/Address shared allowlisted parser: same method with module-owned spec.
var phoneSpec = new RelatedRecordDefinition("Phones", "phoneId", [
    new RelatedField("employeeId", JsonValueKind.Number),
    new RelatedField("phoneType", JsonValueKind.String, 60),
    new RelatedField("dial", JsonValueKind.True),
    new RelatedField("fullPhone", JsonValueKind.String, 60),
    new RelatedField("remarks", JsonValueKind.String, 500, AllowEmpty: true)
], ["employeeId"]);
using (var json = JsonDocument.Parse("""{"employeeId":1,"phoneType":"Mobile","dial":true,"fullPhone":"1234","remarks":""}"""))
{
    var phone = (Dictionary<string, object?>)Invoke(related, "ReadValues", phoneSpec, json.RootElement, false)!;
    Check(phone.Count == 5 && phone["dial"] is true, "Phone shared input parser accepts defined fields");
}
using (var json = JsonDocument.Parse("""{"employeeId":1,"unknown":"X"}"""))
    Reject("Phone shared input allowlist", 422, "Invalid Phones record",
        () => Invoke(related, "ReadValues", phoneSpec, json.RootElement, true));

// Notes and Documents: invalid and duplicate fields, rowVersion, null presence.
var notePatch = Parse(note, "ParsePatch", """{"subject":" Test ","rowVersion":"AQIDBAUGBwg="}""")!;
Check((string)notePatch.GetType().GetProperty("Subject")!.GetValue(notePatch)! == "Test",
    "Note PATCH trims subject");
Reject("Note unknown", 400, "Unknown or immutable note property.",
    () => Parse(note, "ParsePatch", """{"editableOwner":1,"rowVersion":"AQIDBAUGBwg="}"""));
Reject("Note duplicate", 400, "Duplicate note property.",
    () => Parse(note, "ParsePatch", """{"subject":"x","subject":"y"}"""));
Reject("Note rowVersion", 422, "A valid row version is required.",
    () => Parse(note, "ParsePatch", """{"subject":"x"}"""));

var docPatch = Parse(document, "Parse", """{"documentTypeChoiceId":null,"rowVersion":"AQIDBAUGBwg="}""")!;
Check((bool)docPatch.GetType().GetProperty("HasDocumentType")!.GetValue(docPatch)! &&
    docPatch.GetType().GetProperty("DocumentTypeChoiceId")!.GetValue(docPatch) is null,
    "Document explicit-null choice preserves supplied flag");
var noChoice = Parse(document, "Parse", """{"title":" New title ","rowVersion":"AQIDBAUGBwg="}""")!;
Check(!(bool)noChoice.GetType().GetProperty("HasDocumentType")!.GetValue(noChoice)!,
    "Document absent choice stays absent");
Reject("Document duplicate", 400, "Duplicate document property.",
    () => Parse(document, "Parse", """{"title":"x","title":"y"}"""));
Reject("Document invalid choice", 422, "Choose a valid document type.",
    () => Parse(document, "Parse", """{"documentTypeChoiceId":0,"rowVersion":"AQIDBAUGBwg="}"""));

// User-role endpoint rules: exactly one field, array size/types and IDs.
Check((int)Parse(userRoles, "ParseRoleId", """{"roleId":3}""")! == 3,
    "User role assignment accepts positive roleId");
Reject("User role extra properties", 422, "Expected only the roleId field.",
    () => Parse(userRoles, "ParseRoleId", """{"roleId":3,"extra":1}"""));
Reject("User role nonpositive ID", 422, "Select a valid Role.",
    () => Parse(userRoles, "ParseRoleId", """{"roleId":0}"""));
var ids = (int[])Parse(userRoles, "ParseAssignmentIds", """{"assignmentIds":[1,2,2]}""")!;
Check(ids.SequenceEqual([1,2,2]), "User role removal retains original IDs without parser-level deduplication");
Reject("User assignment non-integer", 422, "Assignment IDs must be integers.",
    () => Parse(userRoles, "ParseAssignmentIds", """{"assignmentIds":["bad"]}"""));

const string choiceValidation = "ptsOffice.Api.Modules.AppChoices.AppChoiceWriteValidator";
const string groupValidation = "ptsOffice.Api.Modules.AppChoicesGroups.AppChoiceGroupWriteValidator";
_ = Invoke(choiceValidation, "Validate", "General", "CODE", null);
Check(true, "AppChoice typed input accepted");
Reject("AppChoice name validation", 422, "ChoiceName required (maximum 200 characters)",
    () => Invoke(choiceValidation, "Validate", "", "CODE", null));
_ = Invoke(groupValidation, "Validate", "General", "good-group", null);
Check(true, "AppChoiceGroup typed input accepted");
Reject("AppChoiceGroup code validation", 422, "Invalid GroupKey",
    () => Invoke(groupValidation, "Validate", "General", "INVALID KEY", null));

Console.WriteLine($"Pure parser characterization checks passed: {successful}.");
Console.WriteLine("HTTP, database, account, files, GridId and security regression gates remain separate required tests.");

// Stage C: shared field error construction keeps prior transport metadata.
const string sharedProblems = "ptsOffice.Api.Infrastructure.Http.ApiProblemFactory";
var plainField = (ApiProblem)Invoke(sharedProblems, "Field", "name", "Enter text.", null, null)!;
Check(plainField.Status == 422 && plainField.Message == "Enter text." &&
    plainField.Errors is Dictionary<string, string> plainErrors && plainErrors["name"] == "Enter text." &&
    plainField.Code is null && plainField.Issues is null,
    "Shared field factory retains uncoded master-data error contract");
var codedField = (ApiProblem)Invoke(sharedProblems, "Field", "managerEmployeeId", "Invalid manager.",
    "VALIDATION_FAILED", new ApiIssue[] { new("managerEmployeeId", "invalid") })!;
Check(codedField.Status == 422 && codedField.Code == "VALIDATION_FAILED" &&
    codedField.Errors is Dictionary<string, string> codedErrors && codedErrors["managerEmployeeId"] == "Invalid manager." &&
    codedField.Issues is { Count: 1 } && codedField.Issues[0].Field == "managerEmployeeId" && codedField.Issues[0].Code == "invalid",
    "Shared field factory retains Employee code and issue details");

const string sharedJson = "ptsOffice.Api.Infrastructure.Parsing.JsonWriteParsing";
using (var empty = JsonDocument.Parse("{}"))
{
    Check((bool)Invoke(sharedJson, "ReadActive", empty.RootElement, "isActive", null)!,
        "Shared boolean reader preserves Create default true");
    Check((int)Invoke(sharedJson, "ReadPositiveParentId", empty.RootElement, "countryId", 123) == 123,
        "Shared parent reader preserves PATCH fallback");
}
using (var explicitNull = JsonDocument.Parse("""{"cityName":null}"""))
{
    Check(Invoke(sharedJson, "ReadText", explicitNull.RootElement, "cityName", "Old value", true) is null,
        "Shared text reader preserves explicit allowed null");
    Reject("Shared text rejects disallowed null", 422, "Enter text.",
        () => Invoke(sharedJson, "ReadText", explicitNull.RootElement, "cityName", "Old value", false));
}
