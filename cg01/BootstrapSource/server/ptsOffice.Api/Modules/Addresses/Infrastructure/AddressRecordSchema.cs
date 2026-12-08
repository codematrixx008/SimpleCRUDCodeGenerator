using System.Text.Json;
using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.Addresses;

/// <summary>Server-owned related-record schema. Shared strictly by the compatible
/// HTTP parser and the trusted Data engine; never sourced from request JSON.</summary>
internal static class AddressRecordSchema
{
    internal static readonly RelatedRecordDefinition Definition = new("Addresses", "addressId", [new("entityTypeId", JsonValueKind.Number), new("entityId", JsonValueKind.String, 64), new("addressType", JsonValueKind.String, 60, Choices: ["Mailing", "Business", "Home", "Other"]), new("completeAddress", JsonValueKind.String, 2000), new("map", JsonValueKind.True),], ["entityId", "entityTypeId"]);
}

