// SQL-free application service and contract smoke checks (run using .NET 8).
// Runtime HTTP/SQL/React acceptance is separate from this suite.
using System.Reflection;
using System.Runtime.ExceptionServices;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Localization;
using ptsOffice.Api.Modules.AppChoices;
using ptsOffice.Api.Modules.AppChoicesGroups;

var count = 0;
void Check(bool condition, string label)
{
    if (!condition) throw new InvalidOperationException("FAIL: " + label);
    Console.WriteLine("PASS: " + label);
    count++;
}

var choiceRequest = new AppChoiceWrite(22, "MALE", "Male", null, false);
var createChoice = CreateAppChoiceCommand.From(choiceRequest);
var patchChoice = PatchAppChoiceCommand.From(choiceRequest);
Check(createChoice.GroupId == 22 &&
    createChoice.ChoiceCode == "MALE" && createChoice.ChoiceName == "Male" &&
    createChoice.Notes is null && createChoice.IsActive == false,
    "AppChoice Create preserves all five request values, including false/null");
Check(patchChoice.IsActive == false && patchChoice.Notes is null,
    "AppChoice PATCH keeps existing nullable/retain semantics");
var choiceFake = new FakeChoiceWrites();
var choiceService = new AppChoiceService(choiceFake);
Check((await choiceService.CreateAsync(createChoice, default)).Id == 12 &&
    choiceFake.CreateCommand == createChoice, "Choice Create uses typed write port");
Check((await choiceService.PatchAsync(12, patchChoice, default))?.Id == 12 &&
    choiceFake.PatchCommand == patchChoice, "Choice PATCH uses typed write port");
Check(await choiceService.DeleteAsync(12, default) && choiceFake.DeleteId == 12,
    "Choice Delete routes through write port");

var groupRequest = new AppChoiceGroupWrite("Test-Group", "The Group", null, false);
var createGroup = CreateAppChoiceGroupCommand.From(groupRequest);
var patchGroup = PatchAppChoiceGroupCommand.From(groupRequest);
Check(createGroup.GroupKey == "Test-Group" && createGroup.GroupName == "The Group" &&
    createGroup.Notes is null && createGroup.IsActive == false,
    "Group Create preserves unnormalized key (SQL adapter retains legacy normalization)");
var groupFake = new FakeGroupWrites();
var groupService = new AppChoiceGroupService(groupFake);
Check((await groupService.CreateAsync(createGroup, default)).Id == 25 &&
    groupFake.CreateCommand == createGroup, "Group Create uses typed write port");
Check((await groupService.PatchAsync(25, patchGroup, default))?.Id == 25 &&
    groupFake.PatchCommand == patchGroup, "Group PATCH uses typed write port");
Check(await groupService.DeleteAsync(25, default) && groupFake.DeleteId == 25,
    "Group Delete routes through write port");

// Pure validators are internal by design; reflection tests the existing observable policy
// without making HTTP/SQL-specific validation types public solely for this test.
void Validator(string typeName, string method, params object?[] arguments)
{
    var type = typeof(AppChoiceService).Assembly.GetType(typeName, throwOnError: true)!;
    var execute = type.GetMethod(method, BindingFlags.Static | BindingFlags.NonPublic)!;
    try { _ = execute.Invoke(null, arguments); }
    catch (TargetInvocationException error) when (error.InnerException is not null)
    {
        ExceptionDispatchInfo.Capture(error.InnerException).Throw();
        throw;
    }
}
void Reject(string title, int status, string message, Action action)
{
    try { action(); }
    catch (ApiProblem error)
    {
        Check(error.Status == status && error.Message == message, title);
        return;
    }
    throw new InvalidOperationException("FAIL: " + title + " accepted invalid input");
}
Validator("ptsOffice.Api.Modules.AppChoicesGroups.AppChoiceGroupWriteValidator", "Validate", "Valid", "a-key", null);
Reject("Group key policy", 422, "Invalid GroupKey", () =>
    Validator("ptsOffice.Api.Modules.AppChoicesGroups.AppChoiceGroupWriteValidator", "Validate", "Valid", "INVALID", null));
Reject("Choice name length policy", 422, "ChoiceName required (maximum 200 characters)", () =>
    Validator("ptsOffice.Api.Modules.AppChoices.AppChoiceWriteValidator", "Validate", new string('X',201), "CODE", null));
Validator("ptsOffice.Api.Modules.AppChoices.AppChoiceWriteValidator", "Validate", "Valid", "CODE", null);

var labels = typeof(AppChoiceService).Assembly.GetType(
    "ptsOffice.Api.Modules.AppChoices.AppChoiceTranslationLabels", throwOnError: true)!;
var normalize = labels.GetMethod("Normalize", BindingFlags.Static | BindingFlags.NonPublic)!;
var validLabel = labels.GetMethod("IsValid", BindingFlags.Static | BindingFlags.NonPublic)!;
string? NormalizeLabel(string? input) => (string?)normalize.Invoke(null, [input]);
bool IsValidLabel(string? input) => (bool)validLabel.Invoke(null, [input])!;
Check(NormalizeLabel("  Display Label  ") == "Display Label", "Translation PUT trims label");
Check(!IsValidLabel(NormalizeLabel("  ")), "Translation whitespace rejected at boundary");
Check(!IsValidLabel(NormalizeLabel(new string('X',201))), "Translation length rejected at boundary");

var translated = new FakeTranslations();
var translationService = new AppChoiceTranslationService(translated, new UiLanguageCatalog());
Check(await translationService.WriteAsync(12, "EN", "English Label", default) &&
    translated.Language == "en" && translated.Label == "English Label",
    "Translation matches catalog language case-insensitively");
Check(await translationService.WriteAsync(12, "hi", null, default) && translated.Label is null,
    "Translation DELETE preserves null-label semantics");
Reject("Translation unknown language", 400, "Unsupported label language.", () =>
    translationService.WriteAsync(12, "xx-unknown", "Valid", default).GetAwaiter().GetResult());
Console.WriteLine($"P07 pure service smoke: {count} PASS; live SQL/HTTP/browser verification required separately.");

sealed class FakeChoiceWrites : IAppChoiceRepository
{
    public CreateAppChoiceCommand? CreateCommand;
    public PatchAppChoiceCommand? PatchCommand;
    public int DeleteId;
    public Task<AppChoiceDto> CreateAsync(CreateAppChoiceCommand command, CancellationToken ct)
    { CreateCommand = command; return Task.FromResult(new AppChoiceDto { Id = 12 }); }
    public Task<AppChoiceDto?> PatchAsync(int id, PatchAppChoiceCommand command, CancellationToken ct)
    { PatchCommand = command; return Task.FromResult<AppChoiceDto?>(new AppChoiceDto { Id = id }); }
    public Task<bool> DeleteAsync(int id, CancellationToken ct)
    { DeleteId = id; return Task.FromResult(true); }

    public Task<AppChoiceDto?> GetAsync(int id, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<object> ListAsync(int? groupId, string? search, int page, int pageSize, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<AppChoiceOptionsResult> OptionsAsync(AppChoiceOptionsRequest request, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<object> UsageAsync(int? groupId, string? name, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
}
sealed class FakeGroupWrites : IAppChoiceGroupRepository
{
    public CreateAppChoiceGroupCommand? CreateCommand;
    public PatchAppChoiceGroupCommand? PatchCommand;
    public int DeleteId;
    public Task<AppChoiceGroupDto> CreateAsync(CreateAppChoiceGroupCommand command, CancellationToken ct)
    { CreateCommand = command; return Task.FromResult(new AppChoiceGroupDto { Id = 25 }); }
    public Task<AppChoiceGroupDto?> PatchAsync(int id, PatchAppChoiceGroupCommand command, CancellationToken ct)
    { PatchCommand = command; return Task.FromResult<AppChoiceGroupDto?>(new AppChoiceGroupDto { Id = id }); }
    public Task<bool> DeleteAsync(int id, CancellationToken ct)
    { DeleteId = id; return Task.FromResult(true); }

    public Task<AppChoiceGroupDto?> GetAsync(int id, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<object> ListAsync(string? search, int page, int pageSize, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<IReadOnlyList<AppChoiceGroupDto>> AllAsync(CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<AppChoiceGroupDto?> ByKeyAsync(string key, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
}
sealed class FakeTranslations : IAppChoiceTranslationRepository
{
    public string? Language;
    public string? Label;
    public Task<bool> Write(int id, string code, string? label, CancellationToken ct)
    { Language = code; Label = label; return Task.FromResult(true); }
}
