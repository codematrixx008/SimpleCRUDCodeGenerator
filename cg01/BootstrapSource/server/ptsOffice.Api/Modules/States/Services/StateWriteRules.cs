using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.States;

/// <summary>Module-owned pure input rules, keeping the legacy parser's
/// first-error and normalization ordering. No SQL/HTTP/provider coupling.</summary>
internal static class StateWriteRules
{
    private static readonly string[] Fields = ["code", "name", "isActive", "countryId"];

    internal static StateWrite Create(CreateStateCommand command)
    {
        command.Input.ThrowIfInvalid(Fields);
        var req = command.Request;
        return Validate(new StateWrite(req.Code!, req.Name!, req.IsActive, req.CountryId));
    }

    internal static StateWrite Patch(StateDto current, PatchStateCommand command)
    {
        command.Input.ThrowIfInvalid(Fields);
        return Validate(new StateWrite(command.Code.IsSpecified ? command.Code.Value! : current.Code,
            command.Name.IsSpecified ? command.Name.Value! : current.Name,
            command.IsActive.IsSpecified ? command.IsActive.Value : current.IsActive,
            command.CountryId.IsSpecified ? command.CountryId.Value : current.CountryId));
    }

    private static StateWrite Validate(StateWrite values)
    {
        var request = new CreateStateRequest
        {
            Code = values.Code,
            Name = values.Name,
            IsActive = values.IsActive,
            
            CountryId = values.CountryId
        };
        MasterDataScalarRules.Validate(request, nameof(CreateStateRequest.Code), "code");
        MasterDataScalarRules.Validate(request, nameof(CreateStateRequest.Name), "name");
        return values;
    }
}
