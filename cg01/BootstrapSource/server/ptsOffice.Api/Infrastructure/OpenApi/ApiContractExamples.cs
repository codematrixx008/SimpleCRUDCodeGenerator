using Microsoft.OpenApi.Any;
using Microsoft.OpenApi.Models;
namespace ptsOffice.Api.Infrastructure.OpenApi;
internal static class ApiContractExamples
{
    internal static OpenApiSchema Object(params (string Name,string Type)[] fields)=>new(){Type="object",AdditionalPropertiesAllowed=false,Properties=fields.ToDictionary(x=>x.Name,x=>new OpenApiSchema{Type=x.Type})};
    internal static OpenApiSchema Error()
    {
        var schema=Object(("error","string"),("traceId","string"),("code","string"),("errors","object"),("issues","array"));
        schema.Properties["errors"].AdditionalPropertiesAllowed=true;schema.Properties["errors"].Nullable=true;
        schema.Properties["issues"].Items=Object(("field","string"),("code","string"));schema.Properties["issues"].Nullable=true;
        schema.Example=new OpenApiObject{["error"]=new OpenApiString("This record changed. Reload before saving."),["code"]=new OpenApiString("ROW_VERSION_CONFLICT"),["traceId"]=new OpenApiString("example-reference")};
        schema.Description="Safe application error. Optional fields depend on the operation; authentication challenges can be bodyless. No stack trace, SQL text or session credential is returned.";return schema;
    }
    internal static OpenApiSchema Grid(string action)
    {
        var schema=Object(("GridId","integer"),("PageNumber","integer"),("PageSize","integer"),("IncludeSchema","boolean"),("SearchText","string"),("ColumnIds","array"),("ContextIds","object"),("Filters","object"),("Sort","array"));
        schema.Required.Add("GridId");schema.Properties["GridId"].Format="int32";
        schema.Properties["ColumnIds"].Items=new(){Type="integer",Format="int32"};
        schema.Properties["Sort"].Items=new(){Type="object",AdditionalPropertiesAllowed=true};
        schema.Properties["Filters"].AdditionalPropertiesAllowed=true;schema.Properties["ContextIds"].AdditionalPropertiesAllowed=true;
        schema.Description="GridId/SP wire format uses PascalCase. ContextIds keys depend on the grid (for example entityTypeId/entityId or userId). Numeric ColumnIds come from grid metadata; filters/sort follow the existing grid schema. Response envelope preserves Schema/Data casing.";
        schema.Example=new OpenApiObject{["GridId"]=new OpenApiInteger(1010),["PageNumber"]=new OpenApiInteger(1),["PageSize"]=new OpenApiInteger(25),["IncludeSchema"]=new OpenApiBoolean(true)};
        if(action=="Distinct")schema.Properties["ColumnId"]=new(){Type="integer",Format="int32"};
        if(action=="Export")schema.AdditionalPropertiesAllowed=true;
        return schema;
    }
    internal static OpenApiSchema DocumentMultipart(bool replace)
    {
        var schema=replace?Object(("rowVersion","string"),("file","string")):Object(("entityTypeId","integer"),("entityId","string"),("title","string"),("documentTypeChoiceId","integer"),("file","string"));
        schema.Properties["file"].Format="binary";
        foreach(var key in replace?new[]{"rowVersion","file"}:new[]{"entityTypeId","entityId","title","file"})schema.Required.Add(key);
        schema.Description="Streaming multipart: send every metadata field before file; file MUST be the last part. A normal FormData recipe is in docs/API_DOCUMENTATION.md. 10 MB per file.";return schema;
    }
}
