using CodeGenerator.Api.CodeGeneration.Metadata;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
namespace CodeGenerator.Api.CodeGeneration.Output;

// Preserve retained caller meaning while metadata-driven record fields reorder.
internal static class RetainedParserCompatibility
{
    internal static string[] MissingDtoFields(GenerationMetadata model,string source)
    {
        var dto=CSharpSyntaxTree.ParseText(source).GetRoot().DescendantNodes().OfType<RecordDeclarationSyntax>().SingleOrDefault(r=>r.Identifier.ValueText==model.EntityName+"Dto");
        if(dto is null)return [];
        var names=(dto.ParameterList?.Parameters.Select(p=>p.Identifier.ValueText)??[]).Concat(dto.Members.OfType<PropertyDeclarationSyntax>().Select(p=>p.Identifier.ValueText));
        var known=model.Fields.Select(f=>f.PropertyName).Concat(model.Fields.Where(f=>f.StringArray is not null).Select(f=>f.StringArray!.LogicalPropertyName)).ToHashSet(StringComparer.Ordinal);return names.Where(n=>!known.Contains(n)).Distinct(StringComparer.Ordinal).ToArray();
    }
    internal static string? Rewrite(GenerationMetadata model,string? models,string? parser)
    {
        if(models is null||parser is null)return null;var name=model.EntityName+"Write";
        var records=CSharpSyntaxTree.ParseText(models).GetRoot().DescendantNodes().OfType<RecordDeclarationSyntax>().Where(r=>r.Identifier.ValueText==name).ToArray();
        if(records.Length!=1||records[0].ParameterList is null)throw new InvalidOperationException("Retained parser needs its unambiguous original write constructor contract.");
        var parameters=records[0].ParameterList!.Parameters.Select(p=>p.Identifier.ValueText).ToArray();var known=model.Fields.Where(f=>f.FormCandidate).Select(f=>f.PropertyName).ToHashSet(StringComparer.Ordinal);
        if(parameters.Any(n=>!known.Contains(n)))throw new InvalidOperationException("Retained write field absent from committed metadata.");
        var tree=CSharpSyntaxTree.ParseText(parser);if(tree.GetDiagnostics().Any(d=>d.Severity==DiagnosticSeverity.Error))throw new InvalidOperationException("Invalid retained parser syntax.");
        var edits=new List<(int Position,string Name)>();
        foreach(var call in tree.GetRoot().DescendantNodes().OfType<ObjectCreationExpressionSyntax>().Where(c=>c.Type.ToString()==name))
        {
            if(call.ArgumentList is null||call.ArgumentList.Arguments.Count!=parameters.Length)throw new InvalidOperationException("Retained constructor arity differs.");
            for(var i=0;i<parameters.Length;i++)
            {
                var arg=call.ArgumentList.Arguments[i];if(arg.NameColon is not null)continue;
                if(!arg.RefKindKeyword.IsKind(SyntaxKind.None))throw new InvalidOperationException("Unsupported retained ref argument.");
                edits.Add((arg.Expression.SpanStart,parameters[i]+": "));
            }
        }
        foreach(var e in edits.OrderByDescending(e=>e.Position))parser=parser.Insert(e.Position,e.Name);return parser;
    }
}
