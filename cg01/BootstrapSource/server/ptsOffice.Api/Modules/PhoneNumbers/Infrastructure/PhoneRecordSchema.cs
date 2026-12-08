using System.Text.Json;
using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.PhoneNumbers;

/// <summary>Server-owned related-record schema. Shared strictly by the compatible
/// HTTP parser and the trusted Data engine; never sourced from request JSON.</summary>
internal static class PhoneRecordSchema
{
    internal static readonly RelatedRecordDefinition Definition = new("Phones", "phoneId", [new("employeeId", JsonValueKind.Number), new("phoneType", JsonValueKind.String, 60), new("dial", JsonValueKind.True), new("fullPhone", JsonValueKind.String, 60), new("remarks", JsonValueKind.String, 500, AllowEmpty: true),], ["employeeId"]);
}

