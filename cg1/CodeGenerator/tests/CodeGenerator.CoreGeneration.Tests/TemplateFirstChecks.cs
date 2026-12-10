using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Formatting;

internal static class TemplateFirstChecks
{
    internal static void Run(string root)
    {
        static void Require(bool condition, string name)
        {
            if (!condition) throw new Exception("TFA: " + name);
        }
        static void Reject<T>(Action action) where T : Exception
        {
            try { action(); }
            catch (T) { return; }
            throw new Exception("TFA: expected " + typeof(T).Name);
        }
        var builder = new IndentedCodeBuilder(2);
        builder.AppendLine("root");
        using (builder.IndentScope())
        {
            builder.Append("child").AppendLine(" value");
            try { using var inner = builder.IndentScope(); builder.AppendLine("nested"); throw new FormatException(); }
            catch (FormatException) { }
            builder.BlankLine().AppendBlock("    first\r\n      second");
        }
        builder.AppendVerbatim("SQL  literal\r\n").AppendLine("end");
        Require(builder.ToString() == "root\n  child value\n    nested\n\n  first\n    second\nSQL  literal\r\nend\n", "scope, newlines, nesting and verbatim");
        Reject<InvalidOperationException>(builder.Unindent);
        Reject<ArgumentOutOfRangeException>(() => new IndentedCodeBuilder(0));
        var renderer = new PartialTemplateRenderer(Path.Combine(root, "Server"), default);
        var rows = PartialTemplateRenderer.Collection(new[] {
            PartialTemplateRenderer.Context(("wire_name", "id"), ("optional_marker", ""), ("type_name", "number")),
            PartialTemplateRenderer.Context(("wire_name", "name"), ("optional_marker", "?"), ("type_name", "string"))
        });
        var first = renderer.Render(PartialTemplateId.ModelField, ("fields", rows));
        Require(first == "  id: number;\n  name?: string;", "typed loop and indentation");
        Require(first == renderer.Render(PartialTemplateId.ModelField, ("fields", rows)), "deterministic partial");
        var literal = "{" + JsonSerializer.Serialize("quote\" {{ missing }} \\ line\n") + "}";
        var control = renderer.Render(PartialTemplateId.FieldControl, ("component", "BsInputControl"), ("field_name", literal), ("disabled_prop", " disabled"));
        Require(control == "<BsInputControl fieldName=" + literal + " disabled />", "literal not reparsed as template");
        var guard = renderer.Render(PartialTemplateId.SectionRevisionGuard, ("wire_name", "version"));
        Require(guard == "        if(typeof record.version !== 'string' || !record.version) throw Error('Missing record revision.');", "section revision guard");
        var emptySections = renderer.Render(PartialTemplateId.HookSectionBindings, ("fields_export", "X_FORM_FIELDS"),
            ("sections", PartialTemplateRenderer.Collection(Array.Empty<Scriban.Runtime.ScriptObject>())));
        Require(emptySections == "", "empty section binding");
        var sql = "\"\"\"\n            SELECT 1\n            \"\"\"";
        var reference = renderer.Render(PartialTemplateId.RepositoryReferenceCheck,
            ("sql_name", "parentSql1"), ("sql_literal", sql), ("condition_prefix", "!"),
            ("arguments", "new { ParentId=values.ParentId, CurrentParent=current?.ParentId }"),
            ("wire_literal", JsonSerializer.Serialize("parentId")), ("error_literal", JsonSerializer.Serialize("Choose a valid parent.")));
        Require(reference.StartsWith("        const string parentSql1 = " + sql + ";\n", StringComparison.Ordinal), "raw SQL literal exact preservation");
        Require(reference.Contains("if (!await db.ExecuteScalarAsync<bool>(parentSql1, new { ParentId=values.ParentId, CurrentParent=current?.ParentId }, ct:ct))", StringComparison.Ordinal), "parent argument and condition preservation");
        Reject<InvalidOperationException>(() => PartialTemplateRenderer.Context(("x", 1), ("x", 2)));
        Reject<InvalidOperationException>(() => PartialTemplateRenderer.Context(("x", new object())));
        Reject<InvalidOperationException>(() => renderer.Render((PartialTemplateId)int.MaxValue));
        foreach (var id in Enum.GetValues<PartialTemplateId>())
        {
            var path = Path.Combine(root, "Server", "Templates", "StandardCrud", "Partials", PartialTemplateRenderer.RelativePath(id));
            var template = Scriban.Template.Parse(File.ReadAllText(path), path);
            Require(!template.HasErrors, "partial syntax " + id + ": " + string.Join("; ", template.Messages));
        }
        using var cancel = new CancellationTokenSource();
        cancel.Cancel();
        Reject<OperationCanceledException>(() => new PartialTemplateRenderer(Path.Combine(root, "Server"), cancel.Token).Render(PartialTemplateId.ModelField, ("fields", rows)));
        Console.WriteLine("PASS TFA native builder, partial parse/render, typed loop, escaping, deterministic output, guards and cancellation");
    }
}
