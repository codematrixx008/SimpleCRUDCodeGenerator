using System.Text.Json;

namespace ptsOffice.Api.Modules.Grids;

/// <summary>Grid column preferences are metadata-dependent, so JsonElement remains an
/// explicitly approved protocol value, not a general business write entity.</summary>
public sealed record SaveGridPreferenceCommand(int GridId, int UserId, JsonElement Body, string? ExpectedVersion);
public sealed record ResetGridPreferenceCommand(int GridId, int UserId, string? ExpectedVersion);
