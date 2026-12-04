// P10 SQL-free contract tests. Execute with .NET 8; source presence is NOT a test pass.
// Live multipart upload/cleanup, SQL ownership, rowVersion and idempotency require integration tests.
using System.Reflection;
using System.Runtime.ExceptionServices;
using System.Text.Json;
using ptsOffice.Api.Infrastructure.Files;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Modules.Documents;
using ptsOffice.Api.Modules.Employees;
using ptsOffice.Api.Modules.Notes;
using ptsOffice.Api.Shared.Application;

var passed = 0;
void Check(bool condition, string title)
{
    if (!condition) throw new InvalidOperationException("FAIL: " + title);
    passed++;
    Console.WriteLine("PASS: " + title);
}
object Parse(string typeName, string method, object body)
{
    var type = typeof(NoteRecord).Assembly.GetType(typeName, throwOnError: true)!;
    var entry = type.GetMethod(method, BindingFlags.Static | BindingFlags.NonPublic)!;
    try { return entry.Invoke(null, [body])!; }
    catch (TargetInvocationException error) when (error.InnerException is not null)
    {
        ExceptionDispatchInfo.Capture(error.InnerException).Throw();
        throw;
    }
}
JsonElement Json(string json) => JsonSerializer.Deserialize<JsonElement>(json);
object? Prop(object record, string name) => record.GetType().GetProperty(name)!.GetValue(record);
void Reject(int status, Action action, string title)
{
    try { action(); }
    catch (ApiProblem error) { Check(error.Status == status, title); return; }
    throw new InvalidOperationException("FAIL: accepted invalid " + title);
}

var noteCreate = ((string Subject, string NoteHtml))Parse(
    "ptsOffice.Api.Modules.Notes.NoteWriteParser", "ParseCreate",
    new NoteCreate(2, "7", "  Topic  ", "<p>Note content</p>"));
Check(noteCreate.Subject == "Topic" && noteCreate.NoteHtml.Contains("Note content"),
    "Note Create retains subject trim and rich-text sanitizer");
Reject(422, () => Parse("ptsOffice.Api.Modules.Notes.NoteWriteParser", "ParseCreate",
    new NoteCreate(2, "7", "", "<p>Body</p>")), "Note missing subject 422");
Reject(422, () => Parse("ptsOffice.Api.Modules.Notes.NoteWriteParser", "ParseCreate",
    new NoteCreate(2, "7", "Topic", "<p> </p>")), "Note blank rich text 422");
var notePatch = Parse("ptsOffice.Api.Modules.Notes.NoteWriteParser", "ParsePatch",
    Json("""{"rowVersion":"AAAAAAAAAAA=","subject":" Changed "}"""));
Check((string?)Prop(notePatch,"Subject") == "Changed" && Prop(notePatch,"NoteHtml") is null &&
    ((byte[])Prop(notePatch,"ExpectedVersion")!).Length == 8, "Note sparse PATCH and rowVersion");
Reject(400, () => Parse("ptsOffice.Api.Modules.Notes.NoteWriteParser", "ParsePatch",
    Json("""{"subject":"A","subject":"B","rowVersion":"AAAAAAAAAAA="}""")), "Note duplicate member 400");
Reject(400, () => Parse("ptsOffice.Api.Modules.Notes.NoteWriteParser", "ParsePatch",
    Json("""{"Subject":"Wrong casing"}""")), "Note case-variant unknown 400");
Reject(422, () => Parse("ptsOffice.Api.Modules.Notes.NoteWriteParser", "ParsePatch",
    Json("""{"rowVersion":"invalid"}""")), "Note invalid rowVersion 422");

var documentPatch = Parse("ptsOffice.Api.Modules.Documents.DocumentMetadataWriteParser", "Parse",
    Json("""{"documentTypeChoiceId":null,"rowVersion":"AAAAAAAAAAA="}"""));
Check((bool)Prop(documentPatch,"HasDocumentType")! && Prop(documentPatch,"DocumentTypeChoiceId") is null,
    "Document explicit-null type clears choice");
var documentEmpty = Parse("ptsOffice.Api.Modules.Documents.DocumentMetadataWriteParser", "Parse",
    Json("""{"rowVersion":"AAAAAAAAAAA="}"""));
Check(!(bool)Prop(documentEmpty,"HasDocumentType")!, "Document absent choice retains current");
Reject(400, () => Parse("ptsOffice.Api.Modules.Documents.DocumentMetadataWriteParser", "Parse",
    Json("""{"title":"A","title":"B","rowVersion":"AAAAAAAAAAA="}""")),
    "Document duplicate metadata property 400");
Reject(422, () => Parse("ptsOffice.Api.Modules.Documents.DocumentMetadataWriteParser", "Parse",
    Json("""{"documentTypeChoiceId":0,"rowVersion":"AAAAAAAAAAA="}""")),
    "Document type requires positive integer");
Reject(400, () => Parse("ptsOffice.Api.Modules.Documents.DocumentMetadataWriteParser", "Parse",
    Json("""{"ownerId":7,"rowVersion":"AAAAAAAAAAA="}""")),
    "Document immutable/unknown metadata field 400");

var owner = new EntityOwner(2,"7",1,true);
var noteStore = new FakeNoteWrites();
var notes = new NoteService(noteStore);
await notes.CreateAsync(new CreateNoteCommand(owner,noteCreate.Subject,noteCreate.NoteHtml),default);
Check(noteStore.Created?.Owner == owner, "Note Service delegates typed Create");
var noteCommand = new PatchNoteCommand(9,owner,default,FieldChange<string>.Set("new text"),new byte[8]);
await notes.PatchAsync(noteCommand,default);
Check(noteStore.Patched == noteCommand && !noteCommand.Subject.IsSpecified &&
    noteCommand.NoteHtml.IsSpecified, "Note PATCH preserves missing versus supplied");

IStagedAsset staged = new FakeStagedAsset("12345678901234567890123456789012", "file.pdf", "application/pdf", 234, new byte[32]);
Check(typeof(IStagedAsset).IsAssignableFrom(typeof(StagedFile)),
    "StagedFile implements application-owned metadata contract");
Check(staged.StorageKey.Length == 32 && staged.Sha256.Length == 32,
    "Staged asset contains metadata only, no HTTP stream");
var documentStore = new FakeDocumentWrites();
var availability = new FakeAvailability();
var documents = new DocumentService(documentStore, availability);
await documents.ValidateTypeAsync(4,default);
Check(documentStore.ValidatedType == 4, "Document choice validation delegates to Data port");
var create = new CreateDocumentCommand(owner,"Title",4,staged);
await documents.CreateAsync(create,default);
Check(documentStore.Created == create, "Document Create uses typed staged-file command");
var patchCommand = new PatchDocumentCommand(3,owner,default,FieldChange<int?>.Set(null),new byte[8]);
await documents.PatchAsync(patchCommand,default);
Check(documentStore.Patched == patchCommand && patchCommand.DocumentTypeChoiceId.IsSpecified &&
    patchCommand.DocumentTypeChoiceId.Value is null, "Document PATCH explicit null and absent title");
await documents.ReplaceAsync(new ReplaceDocumentFileCommand(3,owner,new byte[8],staged),default);
Check(documentStore.Replaced?.File == staged, "Document replacement passes trusted staged metadata");
var operation = Guid.NewGuid();
await documents.CreateOnceAsync(new BatchDocumentCreateCommand(owner,"Batch",staged,operation),default);
Check(documentStore.Batched?.OperationId == operation, "Document batch idempotency key passed unchanged");
await documents.LifecycleWriteAsync(new DocumentLifecycleCommand(3,owner,"restore-version",
    "AAAAAAAAAAA=",operation,9,30),default);
Check(documentStore.Lifecycle?.Operation == "restore-version" &&
    documentStore.Lifecycle.VersionId == 9 && documentStore.Lifecycle.RestoreDays == 30 &&
    ReferenceEquals(documentStore.Availability,availability), "Document lifecycle keeps operation/version/retention and storage port");

var profileRecords = new FakeEmployeeFiles();
var profiles = new EmployeeFileService(profileRecords);
Check(await profiles.CanUploadAsync(12,default) && profileRecords.AccountId == 12,
    "Employee profile upload active-account check");
var registration = new EmployeeFileRegistration(staged.StorageKey,staged.OriginalName,
    staged.MimeType,staged.ByteLength,staged.Sha256);
await profiles.RegisterAsync(registration,12,default);
Check(profileRecords.Registration == registration && profileRecords.AccountId == 12,
    "Employee profile register uses authenticated user id");
await profiles.FindVisibleAsync(55,12,true,[1,7],default);
Check(profileRecords.LastVisible == 55 && profileRecords.CanViewAll &&
    profileRecords.EmployeeIds!.SequenceEqual([1,7]), "Employee profile owner scoping passed unchanged");

Console.WriteLine($"P10 SQL-free contract checks: {passed} PASS (when actually executed)");

sealed class FakeNoteWrites : INoteRepository
{
    public CreateNoteCommand? Created;
    public PatchNoteCommand? Patched;
    public Task<NoteRecord> CreateAsync(CreateNoteCommand command,CancellationToken ct)
    { Created=command; return Task.FromResult(Row); }
    public Task<NoteRecord> PatchAsync(PatchNoteCommand command,CancellationToken ct)
    { Patched=command; return Task.FromResult(Row); }
    private static NoteRecord Row => new(9,2,"7","Topic","<p>Body</p>",DateTime.UnixEpoch,1,null,null,new byte[8]);

    public Task<NoteRecord> GetAsync(int id, EntityOwner owner, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
}
sealed record FakeStagedAsset(string StorageKey,string OriginalName,string MimeType,long ByteLength,byte[] Sha256) : IStagedAsset;
sealed class FakeAvailability : IFileAssetAvailability
{
    public bool Exists(string storageKey) => storageKey.Length == 32;
}
sealed class FakeDocumentWrites : IDocumentRepository
{
    public int? ValidatedType;
    public CreateDocumentCommand? Created;
    public PatchDocumentCommand? Patched;
    public ReplaceDocumentFileCommand? Replaced;
    public BatchDocumentCreateCommand? Batched;
    public DocumentLifecycleCommand? Lifecycle;
    public IFileAssetAvailability? Availability;
    private static DocumentRecord Row => new(3,2,"7",4,"Title",null,"f.pdf","application/pdf",123,
        DateTime.UnixEpoch,1,null,null,new byte[8]);
    public Task ValidateTypeAsync(int? choice,CancellationToken ct)
    { ValidatedType=choice; return Task.CompletedTask; }
    public Task<DocumentRecord> CreateAsync(CreateDocumentCommand command,CancellationToken ct)
    { Created=command; return Task.FromResult(Row); }
    public Task<DocumentRecord> PatchAsync(PatchDocumentCommand command,CancellationToken ct)
    { Patched=command; return Task.FromResult(Row); }
    public Task<DocumentRecord> ReplaceAsync(ReplaceDocumentFileCommand command,CancellationToken ct)
    { Replaced=command; return Task.FromResult(Row); }
    public Task<DocumentRecord> CreateOnceAsync(BatchDocumentCreateCommand command,CancellationToken ct)
    { Batched=command; return Task.FromResult(Row); }
    public Task<DocumentLifecycle> LifecycleWriteAsync(DocumentLifecycleCommand command,IFileAssetAvailability files,CancellationToken ct)
    { Lifecycle=command; Availability=files; return Task.FromResult(new DocumentLifecycle(3,"Title",false,null,new byte[8])); }

    public Task<DocumentRecord> GetAsync(int id, EntityOwner owner, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<DocumentContent> ContentAsync(int id, EntityOwner owner, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<DocumentContent> VersionContentAsync(int versionId, EntityOwner owner, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<DocumentLifecycle> LifecycleAsync(int id, EntityOwner owner, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
}
sealed class FakeEmployeeFiles : IEmployeeFileRecords
{
    public int AccountId;
    public int LastVisible;
    public bool CanViewAll;
    public int[]? EmployeeIds;
    public EmployeeFileRegistration? Registration;
    public Task<bool> IsActiveAccountAsync(int userId,CancellationToken ct)
    { AccountId=userId; return Task.FromResult(true); }
    public Task<EmployeeFileAsset> RegisterAsync(EmployeeFileRegistration file,int userId,CancellationToken ct)
    { Registration=file; AccountId=userId; return Task.FromResult(new EmployeeFileAsset(55,file.StorageKey,file.OriginalName,file.MimeType,file.ByteLength)); }
    public Task<EmployeeFileAsset?> FindVisibleAsync(int id,int userId,bool all,int[] employees,CancellationToken ct)
    { LastVisible=id; AccountId=userId; CanViewAll=all; EmployeeIds=employees;
        return Task.FromResult<EmployeeFileAsset?>(new EmployeeFileAsset(id,"key","f.pdf","application/pdf",12)); }
}
