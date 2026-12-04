using System.Text.Json;
using System.Text.Json.Serialization;
namespace ptsOffice.Api.Modules.Skills;
public sealed record SkillDto(int Id, string Code, string Name, bool IsActive, [property: JsonIgnore] string ApplicationAreasJson = "[]")
{
    public string[] ApplicationAreas => JsonSerializer.Deserialize<string[]>(ApplicationAreasJson) ?? [];
}
public sealed record SkillWrite(string Code, string Name, bool IsActive, string ApplicationAreasJson);
