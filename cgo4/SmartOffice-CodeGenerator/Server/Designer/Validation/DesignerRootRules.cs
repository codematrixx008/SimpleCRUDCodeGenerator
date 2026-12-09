namespace CodeGenerator.Api.Services.Designer;

internal static class DesignerRootRules
{
    public static bool IsRoot(string? type) => type is "Page" or "Popup" or "Component" or "Drawer";
    public static bool IsComponent(string? type) => type is "Popup" or "Component" or "Drawer";
}
