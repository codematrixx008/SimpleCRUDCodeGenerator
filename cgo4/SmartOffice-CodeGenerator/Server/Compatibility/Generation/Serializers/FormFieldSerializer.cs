using CodeGenerator.Api.Generation.Models;

namespace CodeGenerator.Api.Generation.Serializers;

public static class FormFieldSerializer
{
    public static string Render(FormFieldGenerationModel field) => Render(field, []);
    public static string Render(FormFieldGenerationModel field, IReadOnlyList<ReviewedExpression> expressions) => "  {\n" +
        string.Join("\n", field.Properties.Select(p => "    " + TypeScriptLiteralSerializer.Identifier(p.Name) + ": " +
            (expressions.SingleOrDefault(e => e.FieldName == field.FieldName && e.Property == p.Name)?.Expression ?? TypeScriptLiteralSerializer.Render(p.Value)) + ",")) + "\n  },";
}
