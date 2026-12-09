using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.AppChoicesGroups;

internal static class AppChoiceGroupWriteValidator
{
    internal static void Validate(string? name, string key, string? notes)
    {
        if (!System.Text.RegularExpressions.Regex.IsMatch(key, "^[a-z][a-z0-9-]{1,79}$"))
            throw ApiProblemFactory.Field("groupKey", "Invalid GroupKey", "VALIDATION_FAILED");
        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length > 200)
            throw ApiProblemFactory.Field("groupName", "GroupName is required (maximum 200 characters)", "VALIDATION_FAILED");
        if (notes?.Length > 500)
            throw ApiProblemFactory.Field("notes", "Notes must have at most 500 characters.", "VALIDATION_FAILED");
    }


}
