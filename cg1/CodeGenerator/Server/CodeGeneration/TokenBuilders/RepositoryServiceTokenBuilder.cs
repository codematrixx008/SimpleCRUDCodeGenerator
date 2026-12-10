using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.CodeGeneration.TokenBuilders;

internal static class RepositoryServiceTokenBuilder
{
    // dbo is the reviewed AR02 standard master-data convention. No physical schema lookup.
    internal static string[] WriteBlockers(GenerationMetadata model)
    {
        var reasons = new List<string>();
        var key = model.Fields.Single(f => f.ColumnId == model.PrimaryKeyColumnId);
        if (key.SqlIsIdentity != true || key.SqlDataType != "int") reasons.Add("Standard create requires an explicitly registered INT identity key.");
        if (!string.IsNullOrWhiteSpace(model.SoftDeleteColumnName)) reasons.Add("Soft-delete policy requires a reviewed module-specific contract.");
        if (!model.Fields.Any(f => f.FormCandidate)) reasons.Add("No supported writable fields.");
        foreach (var field in model.Fields)
        {
            if (field.SqlDataType is null || field.SqlIsNullable is null || field.SqlIsIdentity is null || field.SqlIsComputed is null || field.SqlIsRowVersion is null)
                reasons.Add(field.PropertyName + ": incomplete SQL metadata.");
            if (!field.FormCandidate && field.AuditRole is null && field.ColumnId != model.PrimaryKeyColumnId && field.SqlIsIdentity != true && field.SqlIsComputed != true && field.SqlIsRowVersion != true && field.SqlIsNullable == false && field.SqlDefaultExpression is null)
                reasons.Add(field.PropertyName + ": required storage field has no writable value or declared server default.");
            if (field.FormCandidate && (field.DataType is "date" or "time" or "datetime") && !TemporalWriteMetadata.Supports(field)) reasons.Add(field.PropertyName + ": temporal write conversion is deferred.");
            if (field.FormCandidate && field.DataType == "decimal" && (field.SqlDataType is not ("decimal" or "numeric") || field.Precision is not (>= 1 and <= 28) || field.SqlScale is null)) reasons.Add(field.PropertyName + ": incomplete decimal storage policy.");
        }
        if (model.ReviewNotes.Any(n => n.StartsWith("D010", StringComparison.Ordinal))) reasons.Add("Dynamic option membership requires the reviewed validation contract.");
        return reasons.Distinct(StringComparer.Ordinal).ToArray();
    }

    // Scriban uses AutoIndent=false. Emit a complete, indented C# 12 raw literal
    // for each operation. The delimiter is longer than any quote run in SQL.
    // Other token literals retain the existing escaping contract.
    private static string SqlLiteral(string sql, int declarationIndent)
    {
        if (sql.Any(c => (char.IsControl(c) && c != '\n') || c is '\u2028' or '\u2029'))
            return JsonSerializer.Serialize(sql);
        var quoteCount = 0;
        var maxQuoteCount = 0;
        foreach (var c in sql)
        {
            quoteCount = c == '"' ? quoteCount + 1 : 0;
            maxQuoteCount = Math.Max(maxQuoteCount, quoteCount);
        }
        var delimiter = new string('"', Math.Max(3, maxQuoteCount + 1));
        var indent = new string(' ', declarationIndent + 4);
        return delimiter + "\n" + indent + sql.Replace("\n", "\n" + indent, StringComparison.Ordinal) + "\n" + indent + delimiter;
    }

    internal static void Build(GenerationMetadata model, IDictionary<string, string> tokens, PartialTemplateRenderer partials)
    {
        var key = model.Fields.Single(f => f.ColumnId == model.PrimaryKeyColumnId);
        var version = model.Fields.SingleOrDefault(f => f.SqlIsRowVersion == true);
        var fields = model.Fields.Where(f => f.FormCandidate).OrderBy(f => f.ColumnId).ToArray();
        static string Q(string name) => "[" + name.Replace("]", "]]", StringComparison.Ordinal) + "]";
        static string Literal(string text) => JsonSerializer.Serialize(text);
        static string Param(GenerationField f) => "v" + f.ColumnId.ToString(System.Globalization.CultureInfo.InvariantCulture);
        // The current model represents temporal fields as strings on the wire. Explicitly project
        // ISO-formatted text, preserving SQL NULL. Explicit supported contracts use parameterized conversion.
        static string Projection(GenerationField f, string prefix = "") => f.AuditRole is "CreatedUtc" or "ModifiedUtc"
            ? $"CASE WHEN {prefix}{Q(f.PropertyName)} IS NULL THEN NULL ELSE CONVERT(nvarchar(48), {prefix}{Q(f.PropertyName)}, 126) + N'Z' END AS {Q(f.PropertyName)}"
            : f.SqlDataType == "uniqueidentifier"
            ? $"CONVERT(nvarchar(36), {prefix}{Q(f.PropertyName)}) AS {Q(f.PropertyName)}"
            : f.DataType is "date" or "time" or "datetime"
                ? $"CONVERT(nvarchar(48), {prefix}{Q(f.PropertyName)}, 126) AS {Q(f.PropertyName)}" : $"{prefix}{Q(f.PropertyName)}";
        static string WriteParameter(GenerationField f)
        {
            var parameter = "@" + Param(f);
            if (!TemporalWriteMetadata.Supports(f)) return parameter;
            var sqlType = f.DataType == "date" ? "date" : f.SqlDataType + "(" + f.SqlScale!.Value.ToString(System.Globalization.CultureInfo.InvariantCulture) + ")";
            return $"CONVERT({sqlType}, {parameter}, {(f.DataType == "date" ? 23 : 126)})";
        }
        var table = "[dbo]." + Q(model.SqlTableName ?? model.EntityName);
        var where = Q(key.PropertyName) + "=@KeyValue";
        var projection = string.Join(",\n    ", model.Fields.Select(f => Projection(f)));
        var output = string.Join(",\n    ", model.Fields.Select(f => Projection(f, "INSERTED.")));
        var audit = model.Fields.Where(f => f.AuditRole is not null).OrderBy(f => f.ColumnId).ToArray();
        var hasActor = audit.Any(f => f.AuditRole is "CreatedByUserId" or "ModifiedByUserId");
        static string AuditValue(GenerationField f) => f.AuditRole switch
        {
            "CreatedUtc" or "ModifiedUtc" => "SYSUTCDATETIME()",
            "CreatedByUserId" or "ModifiedByUserId" => "@AuditActorId",
            _ => throw new InvalidOperationException("Unknown audit role.")
        };
        var insertFields = fields.Concat(audit).ToArray();
        var insertValues = fields.Select(WriteParameter).Concat(audit.Select(f =>
            f.AuditRole is "ModifiedUtc" or "ModifiedByUserId" ? "NULL" : AuditValue(f)));
        var updateValues = fields.Select(f => Q(f.PropertyName) + "=" + WriteParameter(f)).Concat(
            audit.Where(f => f.AuditRole is "ModifiedUtc" or "ModifiedByUserId").Select(f => Q(f.PropertyName) + "=" + AuditValue(f)));
        var insert = $"INSERT {table} ({string.Join(", ", insertFields.Select(f => Q(f.PropertyName)))})\nOUTPUT\n    {output}\nVALUES ({string.Join(", ", insertValues)})";
        var update = $"UPDATE {table}\nSET\n    {string.Join(",\n    ", updateValues)}\nOUTPUT\n    {output}\nWHERE {where}";
        tokens.Add("repository_audit_dependency", hasActor ? ", Microsoft.AspNetCore.Http.IHttpContextAccessor auditContext" : "");
        tokens.Add("repository_audit_actor_guard", hasActor
            ? "            if (!ptsOffice.Api.Modules.Auth.AuthSession.TryRead(auditContext.HttpContext?.User, out var auditActorId, out _))\n" +
              "                throw new ptsOffice.Api.Shared.Application.ApplicationFailure(ptsOffice.Api.Shared.Application.ApplicationFailureKind.Forbidden, \"Authenticated audit actor required.\", code: \"AUDIT_ACTOR_REQUIRED\");\n"
            : "");
        var checks=new System.Text.StringBuilder();
        foreach(var f in fields.Where(f=>f.WritePolicy?.Parent is not null))
        {
            var p=f.WritePolicy!.Parent!;
            var condition=Q(p.KeyColumnName!)+"=@ParentId AND ("+Q(p.ActiveColumnName!)+"=1"+(p.AllowCurrentInactive?" OR "+Q(p.KeyColumnName!)+"=@CurrentParent":"")+")";
            var query="SELECT CONVERT(bit, CASE WHEN EXISTS(SELECT 1 FROM [dbo]."+Q(p.TableName!)+" WITH (HOLDLOCK) WHERE "+condition+") THEN 1 ELSE 0 END)";
            var sqlName = "parentSql" + f.ColumnId.ToString(System.Globalization.CultureInfo.InvariantCulture);
            checks.AppendLine(partials.Render(PartialTemplateId.RepositoryReferenceCheck,
                ("sql_name", sqlName), ("sql_literal", SqlLiteral(query, 8)), ("condition_prefix", "!"),
                ("arguments", $"new {{ ParentId=values.{f.PropertyName}, CurrentParent=current?.{f.PropertyName} }}"),
                ("wire_literal", Literal(f.WireName)), ("error_literal", Literal("Choose a valid parent."))));
        }
        foreach (var f in fields.Where(f => f.WritePolicy?.Reference is not null))
        {
            var p = f.WritePolicy!.Reference!;
            var local = p.LocalColumnId is int localId ? fields.Single(x => x.ColumnId == localId) : null;
            var condition = Q(p.KeyColumnName!) + "=@ReferenceId" + (local is null ? "" : " AND " + Q(p.MatchColumnName!) + "=@MatchId");
            var query = "SELECT CONVERT(bit, CASE WHEN EXISTS(SELECT 1 FROM [dbo]." + Q(p.TableName!) + " WITH (HOLDLOCK) WHERE " + condition + ") THEN 1 ELSE 0 END)";
            var args = "new { ReferenceId=values." + f.PropertyName + (local is null ? "" : ", MatchId=values." + local.PropertyName) + " }";
            var notNull = f.SqlIsNullable == true ? "values." + f.PropertyName + " is not null && " : "";
            var sqlName = "referenceSql" + f.ColumnId.ToString(System.Globalization.CultureInfo.InvariantCulture);
            checks.AppendLine(partials.Render(PartialTemplateId.RepositoryReferenceCheck,
                ("sql_name", sqlName), ("sql_literal", SqlLiteral(query, 8)), ("condition_prefix", notNull + "!"),
                ("arguments", args), ("wire_literal", Literal(f.WireName)), ("error_literal", Literal("Choose a valid related value."))));
        }
        var choices = fields.Where(f => f.WritePolicy?.ChoiceGroupId is not null).ToArray();
        tokens.Add("repository_choice_dependency", choices.Length == 0 ? "" : ", ptsOffice.Api.Modules.AppChoices.AppChoiceReferenceValidator choiceValidator");
        if (choices.Length > 0)
        {
            var rows = choices.Select(f => PartialTemplateRenderer.Context(("property_name", f.PropertyName),
                ("group_id", f.WritePolicy!.ChoiceGroupId!.Value), ("wire_literal", Literal(f.WireName))));
            checks.AppendLine(partials.Render(PartialTemplateId.RepositoryChoiceChecks,
                ("fields", PartialTemplateRenderer.Collection(rows))));
        }
        foreach(var f in fields.Where(f=>f.WritePolicy?.UniqueScopeColumnIds is not null))
        {
            var scoped=f.WritePolicy!.UniqueScopeColumnIds!.Select(id=>fields.Single(x=>x.ColumnId==id)).Prepend(f).ToArray();
            var predicate=string.Join(" AND ",scoped.Select(x=>Q(x.PropertyName)+"=@"+Param(x)));
            var query="SELECT CONVERT(bit, CASE WHEN EXISTS(SELECT 1 FROM "+table+" WITH (UPDLOCK,HOLDLOCK) WHERE "+predicate+" AND (@KeyValue IS NULL OR "+Q(key.PropertyName)+"<>@KeyValue)) THEN 1 ELSE 0 END)";
            var parameters=string.Concat(scoped.Select(x=>", "+Param(x)+"=values."+x.PropertyName));
            var sqlName = "uniqueSql" + f.ColumnId.ToString(System.Globalization.CultureInfo.InvariantCulture);
            checks.AppendLine(partials.Render(PartialTemplateId.RepositoryReferenceCheck,
                ("sql_name", sqlName), ("sql_literal", SqlLiteral(query, 8)), ("condition_prefix", ""),
                ("arguments", $"new {{ KeyValue=current?.{key.PropertyName}{parameters} }}"),
                ("wire_literal", Literal(f.WireName)), ("error_literal", Literal("A record with this value already exists in the selected scope."))));
        }
        var has=checks.Length>0;
        tokens.Add("repository_policy_declaration",has?$"    Task ValidateReferencesAsync({model.EntityName}Write values, {model.EntityName}Dto? current, CancellationToken ct);":"");
        tokens.Add("repository_policy_implementation", has ? partials.Render(PartialTemplateId.RepositoryReferenceMethod,
            ("entity_name", model.EntityName), ("checks", checks.ToString())) + "\n" : "");
        tokens.Add("service_create_policy",has?"                await repository.ValidateReferencesAsync(values,null,token);":"");
        tokens.Add("service_patch_policy",has?"                await repository.ValidateReferencesAsync(values,current,token);":"");
        var blockers = WriteBlockers(model);
        tokens.Add("repository_write_guard", blockers.Length == 0 ? "" : "        throw new InvalidOperationException(" + Literal("Repository write preview blocked: " + string.Join("; ", blockers)) + ");");
        tokens.Add("repository_select", SqlLiteral($"SELECT\n    {projection}\nFROM {table}\nWHERE {where}", 12));
        tokens.Add("repository_select_locked", SqlLiteral($"SELECT\n    {projection}\nFROM {table} WITH (UPDLOCK)\nWHERE {where}", 8));
        tokens.Add("repository_save_sql", model.SharedWritePolicy is { } policy
            ? PresenceAwareSql(policy, fields, audit, table, output, where, Q, WriteParameter, AuditValue, partials)
            : "            const string insertSql = " + SqlLiteral(insert, 12) + ";\n" +
              "            const string updateSql = " + SqlLiteral(update, 12) + ";\n" +
              "            var sql = id.HasValue ? updateSql : insertSql;");
        tokens.Add("repository_insert", SqlLiteral(insert, 12));
        tokens.Add("repository_update", SqlLiteral(update, 12));
        tokens.Add("repository_delete", SqlLiteral($"DELETE FROM {table}\nWHERE {where}", 12));
        tokens.Add("repository_parameters", string.Concat(fields.Select(f => $", {Param(f)} = values.{f.PropertyName}")) + (hasActor ? ", AuditActorId = auditActorId" : ""));
        tokens.Add("service_concurrency_check", version is null ? "" :
            $"                if (current.{version.PropertyName} is null || command.ExpectedRowVersion != Convert.ToBase64String(current.{version.PropertyName}))\n                    throw new ApplicationFailure(ApplicationFailureKind.Conflict, \"The record changed. Reload it before saving.\", code: \"ROW_VERSION_CONFLICT\");");
    }
    private static string PresenceAwareSql(ModuleWritePolicy policy, GenerationField[] fields, GenerationField[] audit,
        string table, string output, string where, Func<string,string> quote, Func<GenerationField,string> parameter, Func<GenerationField,string> auditValue,
        PartialTemplateRenderer partials)
    {
        static string Lit(string s) => JsonSerializer.Serialize(s);
        static string Ids(int[] ids) => "new int[] { " + string.Join(", ", ids) + " }";
        var updates = fields.Where(f => policy.UpdateColumnIds.Contains(f.ColumnId)).Select(f =>
            PartialTemplateRenderer.Context(("id", f.ColumnId), ("assignment", Lit(quote(f.PropertyName) + "=" + parameter(f)))));
        var modifiedAudit = audit.Where(f => f.AuditRole is "ModifiedUtc" or "ModifiedByUserId").Select(f =>
            PartialTemplateRenderer.Context(("assignment", Lit(quote(f.PropertyName) + "=" + auditValue(f)))));
        var creates = fields.Where(f => policy.CreateColumnIds.Contains(f.ColumnId)).Select(f =>
            PartialTemplateRenderer.Context(("id", f.ColumnId), ("column_name", Lit(quote(f.PropertyName))), ("parameter", Lit(parameter(f)))));
        var auditFields = audit.Select(f => PartialTemplateRenderer.Context(
            ("column_name", Lit(quote(f.PropertyName))), ("parameter", Lit(f.AuditRole is "ModifiedUtc" or "ModifiedByUserId" ? "NULL" : auditValue(f)))));
        return partials.Render(PartialTemplateId.RepositoryPresenceAware,
            ("update_ids", Ids(policy.UpdateColumnIds)), ("create_ids", Ids(policy.CreateColumnIds)),
            ("required_ids", Ids(policy.RequiredInsertColumnIds)),
            ("updates", PartialTemplateRenderer.Collection(updates)),
            ("modified_audit", PartialTemplateRenderer.Collection(modifiedAudit)),
            ("creates", PartialTemplateRenderer.Collection(creates)),
            ("audit", PartialTemplateRenderer.Collection(auditFields)),
            ("update_prefix", Lit("UPDATE " + table + " SET ")), ("update_suffix", Lit(" OUTPUT " + output + " WHERE " + where)),
            ("default_insert", Lit("INSERT " + table + " OUTPUT " + output + " DEFAULT VALUES")),
            ("insert_prefix", Lit("INSERT " + table + " (")), ("insert_middle", Lit(") OUTPUT " + output + " VALUES (")));
    }

}
