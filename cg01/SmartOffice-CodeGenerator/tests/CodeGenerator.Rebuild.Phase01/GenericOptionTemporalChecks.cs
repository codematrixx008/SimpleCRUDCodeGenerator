using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Models.Designer;

// Synthetic native checks; no SQL or Apply. Uses the same engine and metadata model.
internal static class GenericOptionTemporalChecks
{
    internal static async Task RunAsync(ModuleCodeGenerator engine, AppGenerationSnapshot snapshot)
    {
        var cols = snapshot.Layout.Columns;
        foreach (var c in cols)
        {
            c.SqlIsNullable = true; c.SqlIsIdentity = false; c.SqlIsComputed = false; c.SqlIsRowVersion = false;
            c.SqlDataType = c.DataType switch { "integer" => "int", "boolean" => "bit", "datetime" => "datetime2", _ => "nvarchar" };
        }
        var pk = cols.Single(c => c.ColumnId == snapshot.Table.PrimaryKeyColumnId);
        pk.SqlIsNullable = false; pk.SqlIsIdentity = true;
        var choice = cols.Single(c => c.ColumnName == "Name");
        choice.DataType = "integer"; choice.SqlDataType = "int"; choice.Length = null; choice.IsRequired = false;
        choice.ControlType = "CMB"; choice.ChoiceGroupId = 1; choice.ChoiceValueMode = "id"; choice.ActionKey = "manage.appChoices";
        choice.ValueAdapterKey = "NullableNumericOption";
        choice.OptionColumnsJson = "[{\"key\":\"code\",\"header\":\"Code\",\"searchable\":true}]";
        choice.ValidationSettingsJson = "{\"WritePolicy\":{\"ChoiceSelection\":\"allowPriorInactiveNotDeleted\"}}";
        var parent = cols.Single(c => c.ColumnName == "Description");
        parent.DataType = "integer"; parent.SqlDataType = "int"; parent.IsRequired = false; parent.ControlType = "LKP";
        parent.SourceKey = "Country"; parent.ActionKey = "lookup.country"; parent.ValueAdapterKey = "NullableNumericOption";
        parent.ValidationSettingsJson = "{\"WritePolicy\":{\"Reference\":{\"TableId\":9900,\"KeyColumnId\":99001}}}";
        var child = cols.Single(c => c.ColumnName == "IsActive");
        child.DataType = "integer"; child.SqlDataType = "int"; child.ControlType = "LKP"; child.SourceKey = "StateByCountry";
        child.ActionKey = "lookup.state"; child.ValueAdapterKey = "NullableNumericOption";
        child.OptionDependsOnJson = "{\"countryId\":\"description\"}";
        child.ControlSettingsJson = "{\"ResetOnFilterChange\":false}";
        child.ValidationSettingsJson = JsonSerializer.Serialize(new { WritePolicy = new { Reference = new { TableId = 9901, KeyColumnId = 99011, MatchColumnId = 99012, LocalColumnId = parent.ColumnId } } });
        static AppColumn Int(int table, int id, string name) => new() { TableId = table, ColumnId = id, ColumnName = name, DataType = "integer", SqlDataType = "int", SqlIsNullable = false };
        snapshot = snapshot with { RegisteredTables = new[] {
            new RegisteredTableMetadata(new AppTable { TableId=9900, TableName="ProbeParent", PrimaryKeyColumnId=99001 }, [Int(9900,99001,"Id")]),
            new RegisteredTableMetadata(new AppTable { TableId=9901, TableName="ProbeChild", PrimaryKeyColumnId=99011 }, [Int(9901,99011,"Id"), Int(9901,99012,"ParentId")])
        } };
        var temporal = cols.Single(c => c.ColumnName == "CreatedUtc");
        temporal.FieldName = "temporalValue"; temporal.ColumnHeader = "Temporal value"; temporal.ValidationSettingsJson = "{\"EmptyValue\":null}";
        var doc = snapshot.Layout.Document;
        snapshot = snapshot with { Layout = snapshot.Layout with { Document = doc with {
            AppLayoutMappings = doc.AppLayoutMappings.Append(new DesignerLayout(9,"Control",5,null,null,null,temporal.ColumnId,3,2,7,1,6)).ToArray()
        } } };
        var version = cols.Single(c => c.ColumnName == "HiddenValue");
        version.SqlDataType = "rowversion"; version.SqlIsNullable = false; version.SqlIsRowVersion = true; version.FieldName = "revisionToken";
        var page = doc.AppPages.Single().PageID;
        foreach (var mode in new[] { ("date","date","DAT","date",(int?)null), ("time","time","TIM","time",(int?)0), ("datetime","datetime2","DTM","localDateTime",(int?)3) })
        {
            (temporal.DataType, temporal.SqlDataType, temporal.ControlType, temporal.ValueKind, temporal.SqlScale) = mode;
            var model = GenerationMetadataBuilder.Build(snapshot,page);
            Require(!model.ReviewNotes.Any(n=>n.StartsWith("D010")||n.StartsWith("D034")), "explicit reference and temporal contracts");
            Require(model.ReviewNotes.Any(n=>n.StartsWith("D059", StringComparison.Ordinal)) == (mode.Item1 != "date"), "accepted date-only path while time/local datetime retain native acceptance gates");
            var c = model.Fields.Single(f=>f.ColumnId==choice.ColumnId);
            Require(c.FormCandidate && c.ValueAdapterKey=="NullableNumericOption" && c.FormSchema!.ContainsKey("OptionColumns"), "numeric choice binding");
            var l = model.Fields.Single(f=>f.ColumnId==child.ColumnId);
            Require(l.FormCandidate && l.FormSchema!.ContainsKey("OptionDependsOn") && l.FormSchema["ResetOnFilterChange"] is false, "cascade false preserved");
            var files=await engine.RenderAsync(model);
            Require(files.Count==23,"native output count");
            var repo=files.Single(f=>f.TemplateId=="B05").Content;
            Require(repo.Contains("choiceValidator.IsValidAsync") && repo.Contains("[ParentId]=@MatchId") && !repo.Contains("Repository write preview blocked"), "native reference generation");
            Require(repo.Contains("CONVERT("+mode.Item2+(mode.Item5 is int scale ? "("+scale+")" : "")+", @v"+temporal.ColumnId),"explicit SQL temporal conversion");
            Require(files.Any(f=>f.Content.Contains("DateTime.TryParseExact")) && files.Any(f=>f.Content.Contains("ExpectedRowVersion")), "native validation and existing concurrency");
        }
        // Independent INT option can opt into an existing DB FK, without a catalog lookup
        // or generated bespoke validator. The same engine handles arbitrary source keys.
        parent.ValidationSettingsJson = "{\"WritePolicy\":{\"DatabaseForeignKey\":true}}";
        var fkModel = GenerationMetadataBuilder.Build(snapshot,page);
        Require(!fkModel.ReviewNotes.Any(n=>n.StartsWith("D010")), "reviewed FK policy permits standard write preview");
        Require(fkModel.ReviewNotes.Any(n=>n.StartsWith("D062")), "FK Apply acceptance gate retained");
        var fkRepo=(await engine.RenderAsync(fkModel)).Single(f=>f.TemplateId=="B05").Content;
        Require(!fkRepo.Contains("Repository write preview blocked") && !fkRepo.Contains("[ProbeParent]"), "ordinary scalar write without invented target SQL");
        Require(fkRepo.Contains("@v"+parent.ColumnId) && fkRepo.Contains("[ParentId]=@MatchId"), "parameterized FK write and existing cascade validation");
        parent.ValidationSettingsJson = null;
        Require(GenerationMetadataBuilder.Build(snapshot,page).ReviewNotes.Any(n=>n.StartsWith("D010")), "unreviewed source still blocked");
        parent.ValidationSettingsJson = "{\"WritePolicy\":{\"DatabaseForeignKey\":true}}";
        var prior = child.ValidationSettingsJson;
        child.ValidationSettingsJson = parent.ValidationSettingsJson;
        try { WritePolicyMetadata.Read(child); throw new Exception("Cascade accepted database-only policy."); }
        catch (InvalidOperationException) { }
        child.ValidationSettingsJson = prior;
        var choicePrior=choice.ValidationSettingsJson;
        choice.ValidationSettingsJson=parent.ValidationSettingsJson;
        try { WritePolicyMetadata.Read(choice); throw new Exception("Choice accepted database-only policy."); }
        catch (InvalidOperationException) { }
        choice.ValidationSettingsJson=choicePrior;
        child.OptionDependsOnJson = "{\"countryId\":\"missing\"}";
        try { GenerationMetadataBuilder.Build(snapshot,page); }
        catch (InvalidOperationException) { Console.WriteLine("PASS native generic option/temporal contracts"); return; }
        throw new InvalidOperationException("Missing dependency unexpectedly accepted.");
    }
    private static void Require(bool ok,string description) { if (!ok) throw new InvalidOperationException("Generic control check: "+description); }
}
