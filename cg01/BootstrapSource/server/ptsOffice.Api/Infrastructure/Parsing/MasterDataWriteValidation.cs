using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Infrastructure.Parsing;

/// <summary>
/// Temporary compatibility validator for legacy strict master-data JSON writers.
/// Keep the existing error precedence/messages until their annotated HTTP requests
/// and presence-aware PATCH equivalents pass full HTTP regression testing.
/// </summary>
internal static class MasterDataWriteValidation
{
    internal static void RequireCodeAndName(string? code, string? name)
    {
        if (string.IsNullOrWhiteSpace(code) || code.Length > 30)
            throw ApiProblemFactory.Field("code", "Enter a valid code.");
        if (string.IsNullOrWhiteSpace(name) || name.Length > 150)
            throw ApiProblemFactory.Field("name", "Enter a name of at most 150 characters.");
    }
}
