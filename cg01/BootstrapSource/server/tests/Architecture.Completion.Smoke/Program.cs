// SQL-free AC02/AC03 contract assertions. Requires dotnet 8 SDK.
// Run: dotnet run --project server/tests/Architecture.Completion.Smoke
using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http.Validation;
using ptsOffice.Api.Shared.Application;
using ptsOffice.Api.Shared.Application.Validation;

var passed = 0;
void Check(bool condition, string name)
{
    if (!condition) throw new Exception($"FAIL: {name}");
    Console.WriteLine($"PASS: {name}");
    passed++;
}
FixedJsonStructureValidator.Issue? Inspect(string body)
{
    using var document = JsonDocument.Parse(body);
    return FixedJsonStructureValidator.Inspect(document.RootElement,
        new[] { "code", "name", "isActive", "cityName", "category", "rowVersion" });
}
Check(Inspect("""{"code":"X","name":"Operations","isActive":false}""") is null, "Fixed Create valid fields");
Check(Inspect("""{"code":"X","code":"Y"}""") is { Status: 422, Field: "code" }, "Duplicate field detected");
Check(Inspect("""{"Code":"X"}""") is { Status: 422, Field: "Code" }, "Exact wire casing");
Check(Inspect("""{"code":"X","name":"N","z":42}""") is { Status: 422, Field: "z" }, "Unknown field detected");
Check(Inspect("""[]""") is { Status: 400 }, "Root must be object");
Check(Inspect("""{"code":"X","name":null}""") is null, "Structure does not duplicate token/business validation");
var required = new RequiredAttribute { ErrorMessage = "Name required" };
Check(SpecifiedFieldAnnotations.Validate(default(FieldChange<string?>), "name", required).Count == 0,
    "Absent PATCH field skips Required");
Check(SpecifiedFieldAnnotations.Validate(FieldChange<string?>.Set(null), "name", required).Count == 1,
    "Supplied null PATCH field validates Required");
Check(SpecifiedFieldAnnotations.Validate(FieldChange<string?>.Set("abc"), "name",
    new StringLengthAttribute(2)).Count == 1, "Supplied string length");
Check(SpecifiedFieldAnnotations.Validate(FieldChange<string?>.Set("ab"), "name",
    new StringLengthAttribute(2)).Count == 0, "Valid supplied string");
Check(SpecifiedFieldAnnotations.Validate(FieldChange<bool>.Set(false), "isActive",
    new RequiredAttribute()).Count == 0, "Supplied false is present");
Check(SpecifiedFieldAnnotations.Validate(FieldChange<int>.Set(0), "quantity",
    new RangeAttribute(0, 5)).Count == 0, "Supplied zero is present");
Check(SpecifiedFieldAnnotations.Validate(FieldChange<int>.Set(-1), "quantity",
    new RangeAttribute(0, 5)).Count == 1, "Supplied invalid range rejected");
Console.WriteLine($"AC02/AC03 SQL-free contract tests: {passed} passed.");
