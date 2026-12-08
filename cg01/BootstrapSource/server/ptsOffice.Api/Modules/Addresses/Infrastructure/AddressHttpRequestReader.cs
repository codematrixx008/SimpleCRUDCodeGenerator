using System.Text.Json;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Addresses;

/// <summary>HTTP boundary only: preserves strict field/case/duplicate/token
/// validation and 422 shape of the existing related-record API. Business services
/// and Data repositories receive typed commands, never JsonElement.</summary>
internal static class AddressHttpRequestReader
{
    internal static CreateAddressCommand Create(JsonElement input)
    {
        var values = RelatedRecordWriteParser.ReadValues(AddressRecordSchema.Definition, input, patch: false);
        var request = new CreateAddressRequest
        {
            EntityTypeId = (int)values["entityTypeId"]!,
            EntityId = (string)values["entityId"]!,
            AddressType = (string)values["addressType"]!,
            CompleteAddress = (string)values["completeAddress"]!,
            Map = (bool)values["map"]!,
        };
        return new CreateAddressCommand(
            request.EntityTypeId,
            request.EntityId,
            request.AddressType,
            request.CompleteAddress,
            request.Map);
    }

    internal static PatchAddressCommand Patch(JsonElement input)
    {
        var values = RelatedRecordWriteParser.ReadValues(AddressRecordSchema.Definition, input, patch: true);
        return new PatchAddressCommand(
            Change<int>(values, "entityTypeId"),
            Change<string>(values, "entityId"),
            Change<string>(values, "addressType"),
            Change<string>(values, "completeAddress"),
            Change<bool>(values, "map"));
    }

    private static FieldChange<T> Change<T>(IReadOnlyDictionary<string, object?> values, string name) =>
        values.TryGetValue(name, out var value) ? FieldChange<T>.Set((T)value!) : default;
}
