using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.AppChoices;

internal static class AppChoiceWriteValidator
{
    internal static void Validate(string? name, string? code, string? notes)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length > 200)
            throw ApiProblemFactory.Field("choiceName", "ChoiceName required (maximum 200 characters)", "VALIDATION_FAILED");
        if (string.IsNullOrWhiteSpace(code) || code.Trim().Length > 100)
            throw ApiProblemFactory.Field("choiceCode", "ChoiceCode required (maximum 100 characters)", "VALIDATION_FAILED");
        if (notes?.Length > 500)
            throw ApiProblemFactory.Field("notes", "Notes must have at most 500 characters.", "VALIDATION_FAILED");
    }


}
