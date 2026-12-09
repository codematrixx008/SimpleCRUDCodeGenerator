namespace ptsOffice.Api.Modules.Grids;

/// <summary>Exact legacy If-Match extraction, isolated at HTTP boundary.
/// Do not confuse these versions with account preference ETags.</summary>
internal static class GridPreferenceHeaders
{
    internal static string? ExpectedVersion(string header) =>
        header is { Length: > 0 } version ? version.Trim('"') : null;
}
