using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Roles;

/// <summary>Module-owned pure input rules, keeping the legacy parser's
/// first-error and normalization ordering. No SQL/HTTP/provider coupling.</summary>
internal static class RoleWriteRules
{
    private static readonly string[] Fields = ["code", "name", "isActive", "description"];

    internal static RoleWrite Create(CreateRoleCommand command)
    {
        command.Input.ThrowIfInvalid(Fields);
        var req = command.Request;
        return Validate(new RoleWrite(req.Code!, req.Name!, req.IsActive, req.Description));
    }

    internal static RoleWrite Patch(RoleDto current, PatchRoleCommand command)
    {
        command.Input.ThrowIfInvalid(Fields);
        return Validate(new RoleWrite(command.Code.IsSpecified ? command.Code.Value! : current.Code,
            command.Name.IsSpecified ? command.Name.Value! : current.Name,
            command.IsActive.IsSpecified ? command.IsActive.Value : current.IsActive,
            command.Description.IsSpecified ? command.Description.Value : current.Description));
    }

    private static RoleWrite Validate(RoleWrite values)
    {
        var request = new CreateRoleRequest
        {
            Code = values.Code,
            Name = values.Name,
            IsActive = values.IsActive,
            Description = values.Description
        };
        MasterDataScalarRules.Validate(request, nameof(CreateRoleRequest.Code), "code");
        MasterDataScalarRules.Validate(request, nameof(CreateRoleRequest.Name), "name");
        MasterDataScalarRules.Validate(request, nameof(CreateRoleRequest.Description), "description");
        return values;
    }
}
