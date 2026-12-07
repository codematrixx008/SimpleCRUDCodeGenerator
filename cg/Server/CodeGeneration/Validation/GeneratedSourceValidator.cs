using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Output.Models;

namespace CodeGenerator.Api.Output.Validators;

// Structural checks only. Native TypeScript parse/typecheck is a separate test gate.
public sealed class GeneratedSourceValidator
{
    public IReadOnlyList<GenerationDiagnostic> Validate(string content, FormSchemaGenerationModel model)
    {
        if (!content.Contains("export const " + model.Target.SchemaExport + ":", StringComparison.Ordinal) ||
            (model.Target.FieldsExport is not null && !content.Contains("export const " + model.Target.FieldsExport + " =", StringComparison.Ordinal)))
            throw new GenerationException("OUTPUT_STRUCTURE", "Expected exports missing from rendered source.");
        return [new("NATIVE_VALIDATION_REQUIRED", "warning", "Structural checks only. Compile generated source against the target application before use.")];
    }
}
