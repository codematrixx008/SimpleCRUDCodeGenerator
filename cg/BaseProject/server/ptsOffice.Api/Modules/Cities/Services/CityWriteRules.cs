using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Cities;

/// <summary>Module-owned pure input rules, keeping the legacy parser's
/// first-error and normalization ordering. No SQL/HTTP/provider coupling.</summary>
internal static class CityWriteRules
{
    private static readonly string[] Fields = ["code", "name", "isActive", "stateId"];

    internal static CityWrite Create(CreateCityCommand command)
    {
        command.Input.ThrowIfInvalid(Fields);
        var req = command.Request;
        return Validate(new CityWrite(req.Code!, req.Name!, req.IsActive, req.StateId));
    }

    internal static CityWrite Patch(CityDto current, PatchCityCommand command)
    {
        command.Input.ThrowIfInvalid(Fields);
        return Validate(new CityWrite(command.Code.IsSpecified ? command.Code.Value! : current.Code,
            command.Name.IsSpecified ? command.Name.Value! : current.Name,
            command.IsActive.IsSpecified ? command.IsActive.Value : current.IsActive,
            command.StateId.IsSpecified ? command.StateId.Value : current.StateId));
    }

    private static CityWrite Validate(CityWrite values)
    {
        var request = new CreateCityRequest
        {
            Code = values.Code,
            Name = values.Name,
            IsActive = values.IsActive,
            
            StateId = values.StateId
        };
        MasterDataScalarRules.Validate(request, nameof(CreateCityRequest.Code), "code");
        MasterDataScalarRules.Validate(request, nameof(CreateCityRequest.Name), "name");
        return values;
    }
}
