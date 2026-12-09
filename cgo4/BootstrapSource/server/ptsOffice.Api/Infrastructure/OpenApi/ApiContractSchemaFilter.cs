using Microsoft.OpenApi.Models;
using Swashbuckle.AspNetCore.SwaggerGen;
namespace ptsOffice.Api.Infrastructure.OpenApi;
public sealed class ApiContractSchemaFilter : ISchemaFilter
{
    public void Apply(OpenApiSchema schema,SchemaFilterContext context)
    {
        foreach(var (name,property) in schema.Properties)
        {
            if(name.Contains("password",StringComparison.OrdinalIgnoreCase)||name is "token" or "activationToken" or "resetToken")property.WriteOnly=true;
            if(name.Equals("rowVersion",StringComparison.OrdinalIgnoreCase)){property.Description="Base64 SQL rowversion concurrency token returned by the current record; submit the unchanged token for conditional writes.";property.Type="string";property.Format="byte";}
        }
    }
}
