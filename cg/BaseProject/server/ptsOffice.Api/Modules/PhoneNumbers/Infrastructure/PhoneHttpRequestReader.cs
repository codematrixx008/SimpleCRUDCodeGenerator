using System.Text.Json;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.PhoneNumbers;

/// <summary>HTTP boundary only: preserves strict field/case/duplicate/token
/// validation and 422 shape of the existing related-record API. Business services
/// and Data repositories receive typed commands, never JsonElement.</summary>
internal static class PhoneHttpRequestReader
{
    internal static CreatePhoneCommand Create(JsonElement input)
    {
        var values = RelatedRecordWriteParser.ReadValues(PhoneRecordSchema.Definition, input, patch: false);
        var request = new CreatePhoneRequest
        {
            EmployeeId = (int)values["employeeId"]!,
            PhoneType = (string)values["phoneType"]!,
            Dial = (bool)values["dial"]!,
            FullPhone = (string)values["fullPhone"]!,
            Remarks = (string)values["remarks"]!,
        };
        return new CreatePhoneCommand(
            request.EmployeeId,
            request.PhoneType,
            request.Dial,
            request.FullPhone,
            request.Remarks);
    }

    internal static PatchPhoneCommand Patch(JsonElement input)
    {
        var values = RelatedRecordWriteParser.ReadValues(PhoneRecordSchema.Definition, input, patch: true);
        return new PatchPhoneCommand(
            Change<int>(values, "employeeId"),
            Change<string>(values, "phoneType"),
            Change<bool>(values, "dial"),
            Change<string>(values, "fullPhone"),
            Change<string>(values, "remarks"));
    }

    private static FieldChange<T> Change<T>(IReadOnlyDictionary<string, object?> values, string name) =>
        values.TryGetValue(name, out var value) ? FieldChange<T>.Set((T)value!) : default;
}
