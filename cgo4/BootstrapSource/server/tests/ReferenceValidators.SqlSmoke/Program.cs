// Existing-reference validation only; requires a dedicated SQL database with seeded test records.
// Run: PTS_OFFICE_DISPOSABLE_SQL=... PTS_VALIDATOR_FIXTURE_JSON=/path/to/ids.json
//      dotnet run --project server/tests/ReferenceValidators.SqlSmoke
using System.Text.Json;
using Microsoft.Data.SqlClient;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Files;
using ptsOffice.Api.Modules.AppChoices;
using ptsOffice.Api.Modules.Employees;
using ptsOffice.Api.Shared.Application.ReferenceValidation;

var connectionString = Environment.GetEnvironmentVariable("PTS_OFFICE_DISPOSABLE_SQL");
var fixturePath = Environment.GetEnvironmentVariable("PTS_VALIDATOR_FIXTURE_JSON");
if (string.IsNullOrWhiteSpace(connectionString) || string.IsNullOrWhiteSpace(fixturePath) || !File.Exists(fixturePath))
{
    Console.Error.WriteLine("BLOCKED: requires disposable SQL and a seeded fixture file via PTS_VALIDATOR_FIXTURE_JSON.");
    return 2;
}
using var fixture = JsonDocument.Parse(await File.ReadAllTextAsync(fixturePath));
var root = fixture.RootElement;
int Id(string name)
{
    var id = root.GetProperty(name).GetInt32();
    if (id <= 0) throw new InvalidOperationException($"Missing positive fixture ID: {name}");
    return id;
}
var user = Id("testUserId");
var employee = Id("testEmployeeId");
var choiceActive = Id("employeeActiveChoiceId");
var choiceInactive = Id("employeeInactivePriorChoiceId");
var choiceDeleted = Id("employeeDeletedChoiceId");
var choiceOtherGroup = Id("choiceWrongGroupId");
var docActive = Id("documentActiveChoiceId");
var docDeleted = Id("documentDeletedChoiceId");
var ownPhoto = Id("ownedPhotoFileId");
var ownResume = Id("ownedResumeFileId");
var foreignPhoto = Id("foreignPhotoFileId");
var historicalPhoto = Id("authorizedHistoricalPhotoFileId");
var wrongPurpose = Id("wrongPurposeFileId");
var wrongPhotoMime = Id("wrongPhotoMimeFileId");
var country = Id("countryId");
var otherCountry = Id("otherCountryId");
var state = Id("stateId");
var city = Id("cityId");
var wrongState = Id("stateOfOtherCountryId");
var wrongCity = Id("cityOfOtherStateId");
var checks = 0;
void Check(bool ok, string description)
{
    if (!ok) throw new InvalidOperationException("FAIL " + description);
    Console.WriteLine("PASS " + description);
    checks++;
}

await using var db = new SqlConnection(connectionString);
await db.OpenAsync();
var scope = DbCommandAdapter.ForOwnedConnection(db, null, CancellationToken.None);
var choices = new AppChoiceReferenceValidator();
const AppChoiceSelectionPolicy employeePolicy = AppChoiceSelectionPolicy.EmployeeAllowPriorInactiveNotDeleted;
const AppChoiceSelectionPolicy documentPolicy = AppChoiceSelectionPolicy.DocumentSkipUnchangedOtherwiseRequireActive;
Check(await choices.IsValidAsync(scope, null, null, AppChoiceGroupIds.EmployeeGender, employeePolicy), "Employee null choice");
Check(await choices.IsValidAsync(scope, choiceActive, null, AppChoiceGroupIds.EmployeeGender, employeePolicy), "Employee active choice");
Check(await choices.IsValidAsync(scope, choiceInactive, choiceInactive, AppChoiceGroupIds.EmployeeGender, employeePolicy), "Employee inactive previous choice");
Check(!await choices.IsValidAsync(scope, choiceInactive, null, AppChoiceGroupIds.EmployeeGender, employeePolicy), "Employee inactive new choice rejected");
Check(!await choices.IsValidAsync(scope, choiceDeleted, choiceDeleted, AppChoiceGroupIds.EmployeeGender, employeePolicy), "Employee deleted previous choice rejected");
Check(!await choices.IsValidAsync(scope, choiceOtherGroup, choiceOtherGroup, AppChoiceGroupIds.EmployeeGender, employeePolicy), "Employee wrong-group previous choice rejected");
Check(await choices.IsValidAsync(scope, docActive, null, AppChoiceGroupIds.DocumentType, documentPolicy), "Document active new choice");
Check(await choices.IsValidAsync(scope, docDeleted, docDeleted, AppChoiceGroupIds.DocumentType, documentPolicy), "Document unchanged deleted choice allowed");
Check(!await choices.IsValidAsync(scope, docDeleted, null, AppChoiceGroupIds.DocumentType, documentPolicy), "Document changed deleted choice rejected");
Check(await choices.IsValidAsync(scope, null, docActive, AppChoiceGroupIds.DocumentType, documentPolicy), "Document cleared choice allowed");

var files = new EmployeeProfileFileReferenceValidator();
Check(await files.IsValidAsync(scope, null, ownPhoto, user, employee, FileAssetKind.Photo), "Cleared Photo reference");
Check(await files.IsValidAsync(scope, foreignPhoto, foreignPhoto, user, employee, FileAssetKind.Photo), "Unchanged Photo bypass");
Check(await files.IsValidAsync(scope, ownPhoto, null, user, employee, FileAssetKind.Photo), "Owned Photo");
Check(await files.IsValidAsync(scope, ownResume, null, user, employee, FileAssetKind.Resume), "Owned Resume");
Check(await files.IsValidAsync(scope, historicalPhoto, null, user, employee, FileAssetKind.Photo), "Authorized historical Photo");
Check(!await files.IsValidAsync(scope, foreignPhoto, null, user, employee, FileAssetKind.Photo), "Foreign Photo rejected");
Check(!await files.IsValidAsync(scope, wrongPurpose, null, user, employee, FileAssetKind.Photo), "Wrong-purpose file rejected");
Check(!await files.IsValidAsync(scope, wrongPhotoMime, null, user, employee, FileAssetKind.Photo), "Wrong MIME rejected");
Check(!await files.IsValidAsync(scope, ownPhoto, null, null, employee, FileAssetKind.Photo), "Unknown user rejected");

var location = new LocationHierarchyValidator();
Check(await location.CheckAsync(scope, null, null, null) == LocationHierarchyFailure.None, "All location values null");
Check(await location.CheckAsync(scope, country, null, null) == LocationHierarchyFailure.None, "Country only");
Check(await location.CheckAsync(scope, country, state, city) == LocationHierarchyFailure.None, "Country/State/City hierarchy valid");
Check(await location.CheckAsync(scope, null, state, city) == LocationHierarchyFailure.State, "State without Country rejected first");
Check(await location.CheckAsync(scope, otherCountry, state, city) == LocationHierarchyFailure.State, "State belongs to another Country");
Check(await location.CheckAsync(scope, country, state, wrongCity) == LocationHierarchyFailure.City, "City belongs to another State");
Check(await location.CheckAsync(scope, country, wrongState, city) == LocationHierarchyFailure.State, "Wrong State precedes wrong City");
Check(await location.CheckAsync(scope, country, null, city) == LocationHierarchyFailure.City, "City without State rejected");
Console.WriteLine($"Reference validator SQL integration checks: {checks} PASS; HTTP error/authorization parity requires separate authenticated API fixtures.");
return 0;
