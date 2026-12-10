using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
namespace CodeGenerator.Api.CodeGeneration.Metadata;

// Source-only emission is not runtime acceptance. Every previously blocking
// diagnostic stays blocking except explicitly informational saved visibility.
internal static class GenerationReviewPolicy
{
    internal static string? BlockingCode(string note)
    {
        if (note.StartsWith("D010 ", StringComparison.Ordinal) || note == "AR02 B05: Dynamic option membership requires the reviewed validation contract.") return "WRITE_VALIDATION_REQUIRED";
        foreach (var code in new[] { "D053", "D056", "D057", "D059", "D060", "D061", "D062" })
            if (note.StartsWith(code + " ", StringComparison.Ordinal)) return "CAPABILITY_ACCEPTANCE_" + code;
        if (note.StartsWith("AR02 B05:", StringComparison.Ordinal)) return "WRITE_VALIDATION_REQUIRED";
        return note.StartsWith("D", StringComparison.Ordinal) ? "METADATA_REVIEW" : null;
    }
}
