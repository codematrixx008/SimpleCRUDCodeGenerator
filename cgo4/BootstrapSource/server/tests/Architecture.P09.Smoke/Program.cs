using ptsOffice.Api.Infrastructure.RelatedRecords;
// P09 SQL-free typed related-record contract smoke tests. .NET 8 runtime required.
// These are NOT substitutes for SQL owner/concurrency, HTTP and React regression tests.
using System.ComponentModel.DataAnnotations;
using System.Reflection;
using System.Runtime.ExceptionServices;
using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.PhoneNumbers;
using ptsOffice.Api.Modules.Addresses;
using ptsOffice.Api.Shared.Application;

var count = 0;
void Check(bool result, string label)
{
    if (!result) throw new InvalidOperationException("FAIL: " + label);
    ++count;
    Console.WriteLine("PASS: " + label);
}
JsonElement Json(string input) => JsonSerializer.Deserialize<JsonElement>(input);
T CallReader<T>(string className, string method, string json)
{
    var type = typeof(PhoneDto).Assembly.GetType(className, throwOnError: true)!;
    var info = type.GetMethod(method, BindingFlags.Static | BindingFlags.NonPublic)!;
    try { return (T)info.Invoke(null, new object[]{ Json(json) })!; }
    catch (TargetInvocationException error) when (error.InnerException is not null)
    {
        ExceptionDispatchInfo.Capture(error.InnerException).Throw();
        throw;
    }
}
CreatePhoneCommand PC(string json) => CallReader<CreatePhoneCommand>(
    "ptsOffice.Api.Modules.PhoneNumbers.PhoneHttpRequestReader", "Create", json);
PatchPhoneCommand PP(string json) => CallReader<PatchPhoneCommand>(
    "ptsOffice.Api.Modules.PhoneNumbers.PhoneHttpRequestReader", "Patch", json);
CreateAddressCommand AC(string json) => CallReader<CreateAddressCommand>(
    "ptsOffice.Api.Modules.Addresses.AddressHttpRequestReader", "Create", json);
PatchAddressCommand AP(string json) => CallReader<PatchAddressCommand>(
    "ptsOffice.Api.Modules.Addresses.AddressHttpRequestReader", "Patch", json);
void Reject(int status, Action action, string label)
{
    try { action(); }
    catch (ApiProblem error) { Check(error.Status == status, label); return; }
    throw new InvalidOperationException("FAIL: accepted invalid " + label);
}
var phone = PC("""{"employeeId":7,"phoneType":"Mobile","dial":false,"fullPhone":"+91 98765 43210","remarks":""}""");
Check(phone.EmployeeId == 7 && phone.PhoneType == "Mobile" && !phone.Dial &&
    phone.FullPhone == "+91 98765 43210" && phone.Remarks == "",
    "Phone Create: all five values including false and empty remarks");
var pEmpty = PP("{}");
Check(!pEmpty.EmployeeId.IsSpecified && !pEmpty.Dial.IsSpecified &&
    !pEmpty.Remarks.IsSpecified, "Phone PATCH omitted fields remain absent");
var patchPhone = PP("""{"employeeId":7,"dial":false,"remarks":""}""");
Check(patchPhone.EmployeeId.IsSpecified && patchPhone.EmployeeId.Value == 7 &&
    patchPhone.Dial.IsSpecified && patchPhone.Dial.Value == false &&
    patchPhone.Remarks.IsSpecified && patchPhone.Remarks.Value == "",
    "Phone PATCH preserves supplied owner, false and empty text");
Reject(422, () => PC("""{"employeeId":7,"phoneType":"Mobile","dial":true,"fullPhone":"123"}"""),
    "Phone Create missing remarks remains required");
Reject(422, () => PP("""{"remarks":null}"""), "Phone nullable remarks not newly accepted");
Reject(422, () => PP("""{"dial":false,"dial":true}"""), "Phone duplicate fields rejected");
Reject(422, () => PP("""{"isDeleted":true}"""), "Phone read-only field rejected");
Reject(422, () => PP("""{"Dial":true}"""), "Phone case-variant field rejected");
Reject(422, () => PC("[]"), "Phone non-object Create rejected");
var address = AC("""{"entityTypeId":2,"entityId":"7","addressType":"Home","completeAddress":"A B C","map":false}""");
Check(address.EntityTypeId == 2 && address.EntityId == "7" && address.AddressType == "Home" &&
    address.CompleteAddress == "A B C" && address.Map == false,
    "Address Create string owner, choice and explicit false");
var aEmpty = AP("{}");
Check(!aEmpty.EntityTypeId.IsSpecified && !aEmpty.EntityId.IsSpecified &&
    !aEmpty.Map.IsSpecified, "Address PATCH omitted fields remain absent");
var patchAddress = AP("""{"entityId":"7","map":false,"completeAddress":"New"}""");
Check(patchAddress.EntityId.IsSpecified && patchAddress.EntityId.Value == "7" &&
    patchAddress.Map.IsSpecified && patchAddress.Map.Value == false &&
    patchAddress.CompleteAddress.Value == "New", "Address PATCH preserves string owner and false");
Reject(422, () => AP("""{"entityId":7}"""), "Address numeric entityId rejected");
Reject(422, () => AP("""{"addressType":"Office"}"""), "Address choice policy preserved");
Reject(422, () => AP("""{"addressType":"Home","addressType":"Other"}"""),
    "Address duplicate field rejected");
Reject(422, () => AP("""{"map":null}"""), "Address nullable map not newly accepted");
Reject(422, () => AC("""{"entityTypeId":2,"entityId":"7","addressType":"Home","completeAddress":"A"}"""),
    "Address missing map remains required");
// Annotation model is available for future verified MVC binding, but the
// strict parser still owns current duplicate/required-bool/error compatibility.
var createPhoneRequest = new CreatePhoneRequest { EmployeeId = 7, PhoneType = phone.PhoneType,
    Dial = phone.Dial, FullPhone = phone.FullPhone, Remarks = phone.Remarks };
Check(Validator.TryValidateObject(createPhoneRequest, new ValidationContext(createPhoneRequest),
    new List<ValidationResult>(), validateAllProperties: true), "Phone annotated shape validates known-good input");
var createAddressRequest = new CreateAddressRequest { EntityTypeId = 2, EntityId = address.EntityId,
    AddressType = address.AddressType, CompleteAddress = address.CompleteAddress, Map = address.Map };
Check(Validator.TryValidateObject(createAddressRequest, new ValidationContext(createAddressRequest),
    new List<ValidationResult>(), validateAllProperties: true), "Address annotated shape validates known-good input");

var phoneWrites = new FakePhoneWrites();
var phoneService = new PhoneService(phoneWrites);
Check((await phoneService.CreateAsync(phone, default)).EmployeeId == 7 &&
    phoneWrites.CreateCommand == phone, "Phone Service Create uses typed port");
Check((await phoneService.PatchAsync(9, patchPhone, default))?.PhoneId == 9 &&
    phoneWrites.PatchCommand == patchPhone && phoneWrites.PatchId == 9,
    "Phone Service PATCH uses typed port");
Check(await phoneService.DeleteAsync(9, default) && phoneWrites.DeleteId == 9,
    "Phone Service Delete delegates to data port");
var addressWrites = new FakeAddressWrites();
var addressService = new AddressService(addressWrites);
Check((await addressService.CreateAsync(address, default)).EntityId == "7" &&
    addressWrites.CreateCommand == address, "Address Service Create uses typed port");
Check((await addressService.PatchAsync(11, patchAddress, default))?.AddressId == 11 &&
    addressWrites.PatchCommand == patchAddress && addressWrites.PatchId == 11,
    "Address Service PATCH uses typed port");
Check(await addressService.DeleteAsync(11, default) && addressWrites.DeleteId == 11,
    "Address Service Delete delegates to data port");
var relatedEngine = typeof(PhoneService).Assembly.GetType(
    "ptsOffice.Api.Infrastructure.RelatedRecords.RelatedRecordRepository", throwOnError: true)!;
Check(relatedEngine.GetMethods(BindingFlags.Instance|BindingFlags.Public).Where(m =>
    m.Name is "Create" or "Patch").All(m => m.GetParameters().All(p =>
    p.ParameterType != typeof(JsonElement))),
    "shared related-record Data write surface is not raw JSON");
Console.WriteLine($"P09 SQL-free contract checks: {count} PASS (pending .NET execution)");

sealed class FakePhoneWrites : IPhoneRepository
{
    public CreatePhoneCommand? CreateCommand;
    public PatchPhoneCommand? PatchCommand;
    public int PatchId;
    public int DeleteId;
    public Task<PhoneDto> CreateAsync(CreatePhoneCommand command, CancellationToken ct)
    { CreateCommand = command; return Task.FromResult(new PhoneDto(9,command.EmployeeId,command.PhoneType,command.Dial,command.FullPhone,command.Remarks)); }
    public Task<PhoneDto?> PatchAsync(int id, PatchPhoneCommand command, CancellationToken ct)
    { PatchId=id; PatchCommand=command; return Task.FromResult<PhoneDto?>(new PhoneDto(id,7,"Mobile",false,"123","")); }
    public Task<bool> DeleteAsync(int id, CancellationToken ct)
    { DeleteId=id; return Task.FromResult(true); }

    public Task<PhoneDto?> GetAsync(int id, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<object> ListAsync(RelatedListQuery query, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<object> DistinctAsync(RelatedListQuery query, string columnId, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<object> ExportAsync(RelatedExportRequest query, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
}
sealed class FakeAddressWrites : IAddressRepository
{
    public CreateAddressCommand? CreateCommand;
    public PatchAddressCommand? PatchCommand;
    public int PatchId;
    public int DeleteId;
    public Task<AddressDto> CreateAsync(CreateAddressCommand command, CancellationToken ct)
    { CreateCommand=command; return Task.FromResult(new AddressDto(11,command.EntityTypeId,command.EntityId,command.AddressType,command.CompleteAddress,command.Map)); }
    public Task<AddressDto?> PatchAsync(int id, PatchAddressCommand command, CancellationToken ct)
    { PatchId=id; PatchCommand=command; return Task.FromResult<AddressDto?>(new AddressDto(id,2,"7","Home","A",false)); }
    public Task<bool> DeleteAsync(int id, CancellationToken ct)
    { DeleteId=id; return Task.FromResult(true); }

    public Task<AddressDto?> GetAsync(int id, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<object> ListAsync(RelatedListQuery query, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<object> DistinctAsync(RelatedListQuery query, string columnId, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<object> ExportAsync(RelatedExportRequest query, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
}
