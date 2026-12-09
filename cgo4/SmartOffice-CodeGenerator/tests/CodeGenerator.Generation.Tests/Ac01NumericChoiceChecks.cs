using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Models;

internal static class Ac01NumericChoiceChecks
{
    internal static void Run()
    {
        var options = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        Check(JsonSerializer.Deserialize<AppColumn>("{\"choiceGroupId\":5}", options)!.ChoiceGroupId == 5);
        Check(JsonSerializer.Deserialize<AppColumn>("{\"choiceGroupId\":null}", options)!.ChoiceGroupId is null);
        foreach (var json in new[] { "{\"choiceGroup\":\"document-type\"}", "{\"choiceGroupId\":\"5\"}", "{\"choiceGroupId\":true}", "{\"choiceGroupId\":1.5}", "{\"choiceGroupId\":2147483648}" }) {
            try { JsonSerializer.Deserialize<AppColumn>(json, options); }
            catch (JsonException) { continue; }
            throw new Exception("Invalid group representation accepted");
        }
        var column = new AppColumn { TableId=9100, ColumnId=91002, ColumnName="CategoryChoiceId", FieldName="categoryChoiceId", ColumnHeader="Category", DataType="integer", ControlType="DRP", IncludedInForm=true, ChoiceGroupId=5, ChoiceValueMode="id", ValueAdapterKey="NullableNumericOption", ActionKey="manage.appChoices" };
        var target = new TargetModuleContract(9100, "client/src/modules/test/config/test.schema.ts", "TestFormValues", "../model/TestModel", "TEST_SCHEMA", "TEST_FIELDS", "TEST_ADAPTERS", ["categoryChoiceId"], [], ["manage.appChoices"], [5], Standard:true);
        var resolver = new FormFieldResolver();
        var columns = new Dictionary<int,AppColumn> { [column.ColumnId]=column };
        var output = FormFieldSerializer.Render(resolver.Resolve(column,0,target,columns));
        Check(output.Contains("ChoiceGroupId: 5,") && !output.Contains("ChoiceGroup:"));
        Check(output.Contains("ChoiceValueMode: \"id\"") && output.Contains("manage.appChoices"));
        column.ValueAdapterKey = null;
        var derived = resolver.Resolve(column, 0, target, columns);
        Check(derived.AdapterKey == "NullableNumericOption");
        Check(FormFieldSerializer.Render(derived).Contains("ChoiceGroupId: 5,"));
        // Frozen historical paths retain their explicit adapter behavior.
        Check(FormFieldResolver.AdapterFor(column, false) is null);
        column.ChoiceValueMode = "name";
        try { resolver.Resolve(column, 0, target, columns); throw new Exception("Integer choice accepted name mode"); }
        catch (GenerationException e) when (e.Code == "FIELD_CONFIGURATION") { }
        column.ChoiceValueMode = "id";
        Check(FormFieldResolver.AdapterFor(new AppColumn { DataType="integer", ControlType="DRP", OptionsJson="[0,-1]" }, true) is null);
        Check(FormFieldResolver.AdapterFor(new AppColumn { DataType="integer", ControlType="LKP", SourceKey="Department" }, true) == "NullableNumericOption");
        foreach(var invalid in new[] { -1,0,4 }) {
            column.ChoiceGroupId=invalid;
            try { resolver.Resolve(column,0,target,columns); }
            catch(GenerationException e) when(e.Code=="FIELD_CONFIGURATION") { continue; }
            throw new Exception("Invalid group reference accepted");
        }
        var textField = new AppColumn { TableId=9100, ColumnId=91003, ColumnName="Name", FieldName="name", ColumnHeader="Name", DataType="text", ControlType="TXT", IncludedInForm=true,
            ControlSettingsJson="{\"AutoComplete\":\"email\",\"Keyboard\":{\"enterKeyBehavior\":\"nextField\",\"openOnFocus\":false}}" };
        var textTarget = target with { ModelFields=["name"] };
        var settings = FormFieldSerializer.Render(resolver.Resolve(textField,0,textTarget,new Dictionary<int,AppColumn> { [textField.ColumnId]=textField }));
        Check(settings.Contains("AutoComplete: \"email\"") && settings.Contains("openOnFocus: false"));
        textField.ControlSettingsJson="{\"Keyboard\":{\"enterKeyBehavior\":\"invented\"}}";
        try { resolver.Resolve(textField,0,textTarget,new Dictionary<int,AppColumn> { [textField.ColumnId]=textField }); throw new Exception("Unsupported keyboard policy accepted"); }
        catch(GenerationException e) when(e.Code=="FIELD_CONFIGURATION") { }
        Console.WriteLine("PASS AC01 strict numeric/null identities, retired payload rejection, catalog bounds and numeric schema/value/action binding.");
    }
    private static void Check(bool condition) { if(!condition) throw new Exception("Numeric choice contract failed"); }
}
