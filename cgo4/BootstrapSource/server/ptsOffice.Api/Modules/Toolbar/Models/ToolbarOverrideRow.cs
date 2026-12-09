namespace ptsOffice.Api.Modules.Toolbar;

/// <summary>Presentation-only override of a registered action.</summary>
public sealed record ToolbarOverrideRow(int ActionId, bool IsVisible);

public sealed record PageToolbarOverridesResponse(int ChildTabId, ToolbarOverrideRow[] Overrides);
public sealed record SectionToolbarOverridesResponse(int ChildTabId, string SectionId, ToolbarOverrideRow[] Overrides);
