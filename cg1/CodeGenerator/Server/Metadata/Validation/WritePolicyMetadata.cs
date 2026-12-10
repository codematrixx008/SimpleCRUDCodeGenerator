using CodeGenerator.Api.CodeGeneration.Metadata;
using System.Text.Json;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Models;

namespace CodeGenerator.Api.Services;

public sealed record ParentWritePolicy(int TableId,int KeyColumnId,int ActiveColumnId,bool AllowCurrentInactive,string? TableName=null,string? KeyColumnName=null,string? ActiveColumnName=null);
public sealed record ReferenceWritePolicy(int TableId,int KeyColumnId,int? MatchColumnId=null,int? LocalColumnId=null,string? TableName=null,string? KeyColumnName=null,string? MatchColumnName=null);
public sealed record ColumnWritePolicy(string? Normalize,string? Pattern,ParentWritePolicy? Parent,int[]? UniqueScopeColumnIds, ReferenceWritePolicy? Reference=null, int? ChoiceGroupId=null, bool DatabaseForeignKey=false);

// Owner-approved explicit AppColumnProperties policy. Never infer a relationship from SourceKey.
public static class WritePolicyMetadata
{
    private static InvalidOperationException Invalid(string message)=>new("Write policy: "+message);
    private static void Shape(JsonElement e,params string[] keys)
    {
        if(e.ValueKind!=JsonValueKind.Object)throw Invalid("Expected object.");
        var seen=new HashSet<string>(StringComparer.Ordinal);
        foreach(var p in e.EnumerateObject())if(!keys.Contains(p.Name,StringComparer.Ordinal)||!seen.Add(p.Name))throw Invalid("Unknown or duplicate setting: "+p.Name);
    }
    private static int Id(JsonElement e,string key)=>e.TryGetProperty(key,out var v)&&v.ValueKind==JsonValueKind.Number&&v.TryGetInt32(out var id)&&id>0?id:throw Invalid("Positive registered "+key+" required.");
    public static ColumnWritePolicy? Read(AppColumn c)
    {
        if(c.ValidationSettingsJson is null)return null;
        if (AuditRoleMetadata.Read(c) is not null || ExactNumberMetadata.Resolve(c) is not null) return null;
        if(c.ValidationSettingsJson.Length>8192)throw Invalid("JSON too large.");
        using var doc=JsonDocument.Parse(c.ValidationSettingsJson);var root=doc.RootElement;Shape(root,"EmptyValue","WritePolicy");
        if(root.TryGetProperty("EmptyValue",out var empty)&&(empty.ValueKind!=JsonValueKind.Null||c.SqlIsNullable!=true||!(c.DataType=="text"||c.DataType is "date" or "time" or "datetime"||NumericOptionMetadata.SupportsNumericOptionAdapter(c))))throw Invalid("EmptyValue:null requires supported nullable storage.");
        if(!root.TryGetProperty("WritePolicy",out var p))return null;Shape(p,"Normalize","Pattern","Parent","UniqueScopeColumnIds","Reference","ChoiceSelection","DatabaseForeignKey");
        string? normalize=null,pattern=null;
        if(p.TryGetProperty("Normalize",out var n))
        {
            normalize=n.GetString();if(c.DataType!="text"||normalize is not ("trim" or "upperInvariant"))throw Invalid("Unsupported normalization.");
        }
        if(p.TryGetProperty("Pattern",out var pat))
        {
            pattern=pat.GetString();if(c.DataType!="text"||pattern is null||pattern.Length>128||!Regex.IsMatch(pattern,@"\A\^\[[A-Za-z0-9-]+\]\{[1-9][0-9]{0,2}(?:,[1-9][0-9]{0,2})?\}\$\z",RegexOptions.CultureInvariant,TimeSpan.FromMilliseconds(100)))throw Invalid("Pattern outside reviewed portable ASCII subset.");
            _=new Regex(pattern,RegexOptions.CultureInvariant|RegexOptions.NonBacktracking,TimeSpan.FromMilliseconds(100));
        }
        ParentWritePolicy? parent=null;
        if(p.TryGetProperty("Parent",out var r))
        {
            Shape(r,"TableId","KeyColumnId","ActiveColumnId","AllowCurrentInactive");
            if(c.DataType!="integer"||c.SqlDataType!="int"||c.SqlIsNullable!=false||c.ValueAdapterKey!="NullableNumericOption")throw Invalid("Parent requires explicit NOT NULL INT option adapter.");
            if(!r.TryGetProperty("AllowCurrentInactive",out var a)||a.ValueKind is not (JsonValueKind.True or JsonValueKind.False))throw Invalid("Explicit current-inactive policy required.");
            parent=new(Id(r,"TableId"),Id(r,"KeyColumnId"),Id(r,"ActiveColumnId"),a.GetBoolean());
        }
        // Explicit reference existence/match contract. Not inferred from the UI SourceKey.
        ReferenceWritePolicy? reference = null;
        if (p.TryGetProperty("Reference", out var rf))
        {
            Shape(rf,"TableId","KeyColumnId","MatchColumnId","LocalColumnId");
            if (parent is not null || c.SourceKey is null || c.ChoiceGroupId is not null || !NumericOptionMetadata.SupportsNumericOptionAdapter(c) || c.SqlIsNullable is null)
                throw Invalid("Reference requires an explicitly registered INT source binding and no competing Parent policy.");
            var hasMatch = rf.TryGetProperty("MatchColumnId", out _);
            if (hasMatch != rf.TryGetProperty("LocalColumnId", out _)) throw Invalid("Reference match requires both registered column IDs.");
            reference = new(Id(rf,"TableId"), Id(rf,"KeyColumnId"), hasMatch ? Id(rf,"MatchColumnId") : null, hasMatch ? Id(rf,"LocalColumnId") : null);
            if (reference.LocalColumnId == c.ColumnId || reference.MatchColumnId == reference.KeyColumnId) throw Invalid("Invalid reference match identity.");
        }
        int? choiceGroup = null;
        if (p.TryGetProperty("ChoiceSelection", out var choice))
        {
            if (choice.ValueKind != JsonValueKind.String || choice.GetString() != "allowPriorInactiveNotDeleted" ||
                c.ChoiceGroupId is not > 0 || c.SourceKey is not null || !NumericOptionMetadata.SupportsNumericOptionAdapter(c) || c.SqlIsNullable is null || parent is not null || reference is not null)
                throw Invalid("ChoiceSelection requires explicit ID binding and the reviewed prior-inactive policy.");
            choiceGroup = c.ChoiceGroupId;
        }
        // Explicit owner-reviewed reliance on an existing database foreign key for basic CRUD.
        // Never infer this policy from a SourceKey, and never replace AppChoices or cascade checks.
        var databaseForeignKey = false;
        if (p.TryGetProperty("DatabaseForeignKey", out var fk))
        {
            if (fk.ValueKind != JsonValueKind.True || string.IsNullOrWhiteSpace(c.SourceKey) ||
                c.ChoiceGroupId is not null || c.OptionDependsOnJson is not null ||
                !NumericOptionMetadata.SupportsNumericOptionAdapter(c) || c.SqlIsNullable is null ||
                parent is not null || reference is not null || choiceGroup is not null)
                throw Invalid("DatabaseForeignKey requires an explicit true, independent registered INT option binding, without competing reference/group policies.");
            databaseForeignKey = true;
        }
        int[]? scopes=null;
        if(p.TryGetProperty("UniqueScopeColumnIds",out var u))
        {
            if(u.ValueKind!=JsonValueKind.Array||u.GetArrayLength()>8)throw Invalid("Invalid unique scope.");
            scopes=u.EnumerateArray().Select(v=>v.ValueKind==JsonValueKind.Number&&v.TryGetInt32(out var id)&&id>0?id:throw Invalid("Invalid scope ID.")).ToArray();
            if(scopes.Distinct().Count()!=scopes.Length||scopes.Contains(c.ColumnId))throw Invalid("Duplicate/self unique scope.");
        }
        if(normalize is null&&pattern is null&&parent is null&&scopes is null&&reference is null&&choiceGroup is null&&!databaseForeignKey)throw Invalid("Empty policy.");
        return new(normalize,pattern,parent,scopes,reference,choiceGroup,databaseForeignKey);
    }
    public static ColumnWritePolicy? Resolve(AppColumn c,AppGenerationSnapshot snapshot)
    {
        var policy=Read(c);
        if (policy?.Reference is {} reference)
        {
            var target = snapshot.RegisteredTables?.SingleOrDefault(t => t.Table.TableId == reference.TableId) ?? throw Invalid("Reference table must come from committed App metadata.");
            if (target.Table.TableId == c.TableId || target.Table.SoftDeleteColumnName is not null) throw Invalid("Self references and soft-deleted targets require a separate reviewed write contract.");
            var targetKey = target.Columns.SingleOrDefault(x => x.TableId == reference.TableId && x.ColumnId == reference.KeyColumnId);
            if (targetKey is null || targetKey.ColumnId != target.Table.PrimaryKeyColumnId || targetKey.SqlDataType != "int" || targetKey.SqlIsNullable != false) throw Invalid("Reference key must be a registered non-null INT primary key.");
            var match = reference.MatchColumnId is int matchId ? target.Columns.SingleOrDefault(x => x.TableId == reference.TableId && x.ColumnId == matchId) : null;
            if (reference.MatchColumnId is not null && (match is null || match.SqlDataType != "int")) throw Invalid("Reference match must be a registered INT column.");
            foreach (var name in new[] { target.Table.TableName, targetKey.ColumnName, match?.ColumnName }.OfType<string>())
                if (!Regex.IsMatch(name,"^[A-Za-z_][A-Za-z0-9_]*$",RegexOptions.CultureInvariant)) throw Invalid("Invalid SQL identifier.");
            return policy with { Reference = reference with { TableName = target.Table.TableName, KeyColumnName = targetKey.ColumnName, MatchColumnName = match?.ColumnName } };
        }
        if(policy?.Parent is not {} parent)return policy;
        var table=snapshot.RegisteredTables?.SingleOrDefault(t=>t.Table.TableId==parent.TableId)??throw Invalid("Parent table must come from committed App metadata.");
        var key=table.Columns.SingleOrDefault(x=>x.TableId==parent.TableId&&x.ColumnId==parent.KeyColumnId);
        var active=table.Columns.SingleOrDefault(x=>x.TableId==parent.TableId&&x.ColumnId==parent.ActiveColumnId);
        if(key is null||key.ColumnId!=table.Table.PrimaryKeyColumnId||key.SqlDataType!="int"||key.SqlIsNullable!=false||active is null||active.SqlDataType!="bit"||active.SqlIsNullable!=false)throw Invalid("Parent key/active storage not registered.");
        foreach(var name in new[]{table.Table.TableName,key.ColumnName,active.ColumnName})if(!Regex.IsMatch(name,"^[A-Za-z_][A-Za-z0-9_]*$",RegexOptions.CultureInvariant))throw Invalid("Invalid SQL identifier.");
        return policy with{Parent=parent with{TableName=table.Table.TableName,KeyColumnName=key.ColumnName,ActiveColumnName=active.ColumnName}};
    }
}
