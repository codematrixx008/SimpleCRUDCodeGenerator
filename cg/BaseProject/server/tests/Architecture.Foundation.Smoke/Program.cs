// Pure foundation contract smoke checks; no database access or business writes.
// Execute: dotnet run --project server/tests/Architecture.Foundation.Smoke
using System.ComponentModel.DataAnnotations;
using ptsOffice.Api.Shared.Application;

var passed = 0;
void Check(bool condition, string description)
{
    if (!condition) throw new InvalidOperationException($"FAIL: {description}");
    Console.WriteLine($"PASS: {description}");
    passed++;
}

Check(!default(FieldChange<string?>).IsSpecified, "Default PATCH field is omitted");
var cleared = FieldChange<string?>.Set(null);
Check(cleared.IsSpecified && cleared.Value is null, "Explicit PATCH null retains presence");
var zero = FieldChange<int>.Set(0);
Check(zero.IsSpecified && zero.Value == 0, "Explicit integer zero retains presence");
var off = FieldChange<bool>.Set(false);
Check(off.IsSpecified && off.Value == false, "Explicit false retains presence");
var empty = FieldChange<string?>.Set("");
Check(empty.IsSpecified && empty.Value == "", "Explicit empty string retains presence");

var request = new ExampleRequest();
Check(ScalarAnnotations.ValidateSupplied(request, nameof(ExampleRequest.Name),
    default(FieldChange<string?>)).Count == 0, "Absent PATCH name skips Create Required");
Check(ScalarAnnotations.ValidateSupplied(request, nameof(ExampleRequest.Name),
    FieldChange<string?>.Set(null)).Count > 0, "Supplied null runs Required validation");
Check(ScalarAnnotations.ValidateSupplied(request, nameof(ExampleRequest.Name),
    FieldChange<string?>.Set("123456")).Count > 0, "Supplied value runs StringLength validation");
Check(ScalarAnnotations.ValidateSupplied(request, nameof(ExampleRequest.Name),
    FieldChange<string?>.Set("123")).Count == 0, "Valid supplied scalar passes annotations");
Check(ScalarAnnotations.ValidateSupplied(request, nameof(ExampleRequest.Count),
    FieldChange<int?>.Set(0)).Count > 0, "Explicit zero runs Range validation");
Check(ScalarAnnotations.ValidateSupplied(request, nameof(ExampleRequest.Count),
    FieldChange<int?>.Set(2)).Count == 0, "Valid positive number passes Range validation");

var failure = new ApplicationFailure(ApplicationFailureKind.Validation, "Invalid item", "VALIDATION_FAILED",
    new Dictionary<string, string> { ["name"] = "Name required" },
    [new ApplicationIssue("name", "REQUIRED")]);
Check(failure.Kind == ApplicationFailureKind.Validation && failure.Fields?["name"] == "Name required" &&
    failure.Issues?.Single().Code == "REQUIRED", "Application failure carries stable typed issue fields");
Check(new ActorContext(7, 11).UserId == 7, "Actor context is an HTTP-neutral value");
Console.WriteLine($"PASS: {passed} foundation checks. SQL/HTTP runtime gates are separate.");

internal sealed class ExampleRequest
{
    [Required]
    [StringLength(5)]
    public string? Name { get; init; }

    [Range(1, 10)]
    public int? Count { get; init; }
}
