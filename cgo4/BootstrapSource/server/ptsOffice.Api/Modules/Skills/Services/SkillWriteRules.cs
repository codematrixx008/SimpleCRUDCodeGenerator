using System.Text.Json;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Skills;

/// <summary>Module-owned pure input rules, keeping the legacy parser's
/// first-error and normalization ordering. No SQL/HTTP/provider coupling.</summary>
internal static class SkillWriteRules
{
    private static readonly string[] Fields = ["code", "name", "isActive", "applicationAreas"];

    internal static SkillWrite Create(CreateSkillCommand command)
    {
        command.Input.ThrowIfInvalid(Fields);
        var req = command.Request;
        return Validate(new SkillWrite(req.Code!, req.Name!, req.IsActive, SerializeAreas(req.ApplicationAreas)));
    }

    internal static SkillWrite Patch(SkillDto current, PatchSkillCommand command)
    {
        command.Input.ThrowIfInvalid(Fields);
        return Validate(new SkillWrite(command.Code.IsSpecified ? command.Code.Value! : current.Code,
            command.Name.IsSpecified ? command.Name.Value! : current.Name,
            command.IsActive.IsSpecified ? command.IsActive.Value : current.IsActive,
            command.ApplicationAreas.IsSpecified ? SerializeAreas(command.ApplicationAreas.Value!) : current.ApplicationAreasJson));
    }

    private static SkillWrite Validate(SkillWrite values)
    {
        var request = new CreateSkillRequest
        {
            Code = values.Code,
            Name = values.Name,
            IsActive = values.IsActive
        };
        MasterDataScalarRules.Validate(request, nameof(CreateSkillRequest.Code), "code");
        MasterDataScalarRules.Validate(request, nameof(CreateSkillRequest.Name), "name");
        return values;
    }
    private static string SerializeAreas(string[] areas)
    {
        // Called only after HTTP array token/membership checks; keep the
        // existing sorted JSON storage representation and list order.
        if (areas is null || areas.Length > 5)
            MasterDataScalarRules.Fail("applicationAreas", "Choose valid application areas.");
        if (areas.Any(item => item is not ("web" or "desktop" or "mobile" or "data" or "operations"))
            || areas.Distinct().Count() != areas.Length)
            MasterDataScalarRules.Fail("applicationAreas", "Choose distinct valid application areas.");
        return JsonSerializer.Serialize(areas.Order());
    }
}
