using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using System.Text.Json;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

public sealed record SectionPopupPresentation(int Width = 800, int? Height = null, string Position = "Center",
    bool ShowCloseButton = true, bool CloseOnEscape = true, bool CloseOnOutsideClick = false)
{
    public static SectionPopupPresentation Read(JsonElement settings)
    {
        if (settings.ValueKind != JsonValueKind.Object || !settings.TryGetProperty("Presentation",out var p)) return new();
        if (p.ValueKind != JsonValueKind.Object) throw Invalid("Presentation");
        int? Size(string key, int? fallback, int min) {
            if (!p.TryGetProperty(key,out var value)) return fallback;
            if (key == "Height" && value.ValueKind == JsonValueKind.String && value.GetString() == "Auto") return null;
            if (value.ValueKind != JsonValueKind.Number || !value.TryGetInt32(out var size) || size < min || size > 2400) throw Invalid(key);
            return size;
        }
        bool Flag(string key,bool fallback) => !p.TryGetProperty(key,out var value) ? fallback : value.ValueKind switch {
            JsonValueKind.True => true, JsonValueKind.False => false, _ => throw Invalid(key)
        };
        var position = p.TryGetProperty("Position",out var pos) && pos.ValueKind == JsonValueKind.String ? pos.GetString() : p.TryGetProperty("Position",out _) ? null : "Center";
        if (position is not ("Center" or "Right")) throw Invalid("Position");
        if (!Flag("ShowHeader",true) || !Flag("ShowFooter",true)) throw Invalid("ShowHeader/ShowFooter overrides are not supported by the existing form/dialog contract");
        return new(Size("Width",800,240)!.Value,Size("Height",null,120),position,Flag("ShowCloseButton",true),Flag("CloseOnEscape",true),Flag("CloseOnOutsideClick",false));
    }
    private static InvalidOperationException Invalid(string field) => new("CG_REBUILD_SECTION_GRID: Invalid or unsupported popup " + field);
}
