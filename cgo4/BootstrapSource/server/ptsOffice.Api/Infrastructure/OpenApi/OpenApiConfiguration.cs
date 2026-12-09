using System.Reflection;
using Microsoft.OpenApi.Models;
using ptsOffice.Api.Configuration;
namespace ptsOffice.Api.Infrastructure.OpenApi;
public static class OpenApiConfiguration
{
    public static void AddApplicationDocumentation(this WebApplicationBuilder builder)
    {
        builder.Services.AddEndpointsApiExplorer();
        builder.Services.AddSwaggerGen(options =>
        {
            options.SwaggerDoc("v1", new OpenApiInfo { Title="BTS Office Employee API",Version="v1",Description="Current HTTP contracts. Cookie login uses the existing HttpOnly session. Unsafe requests also require X-CSRF-Token. Owner/operator restrictions remain enforced. See docs/API_DOCUMENTATION.md for streaming uploads and SignalR." });
            options.CustomSchemaIds(type => (type.FullName ?? type.Name).Replace('+','.').Replace('`','_').Replace('[','_').Replace(']','_').Replace(',','_').Replace(' ','_'));
            options.CustomOperationIds(api => ((api.ActionDescriptor.RouteValues.TryGetValue("controller",out var controller)?controller:null) ?? "Application") + "_" + ((api.ActionDescriptor.RouteValues.TryGetValue("action",out var action)?action:null) ?? api.RelativePath?.Replace('/','_')) + "_" + api.HttpMethod);
            options.SupportNonNullableReferenceTypes();
            options.AddSecurityDefinition("CookieSession", new OpenApiSecurityScheme { Type=SecuritySchemeType.ApiKey,In=ParameterLocation.Cookie,Name="PTS.Office.Employee.Session",Description="Browser-managed HttpOnly cookie. Use /api/auth/login. Do not paste cookie values into Authorize." });
            options.AddSecurityDefinition("LocalizationBearer",new OpenApiSecurityScheme {Type=SecuritySchemeType.Http,Scheme="bearer",Description="Existing LocalizationAdmin translation operations only."});
            options.OperationFilter<ApiContractOperationFilter>();
            options.SchemaFilter<ApiContractSchemaFilter>();
            var xml=Path.ChangeExtension(Assembly.GetExecutingAssembly().Location,".xml");
            if(File.Exists(xml))options.IncludeXmlComments(xml);
        });
    }
    public static void UseApplicationDocumentation(this WebApplication app)
    {
        var settings=app.Configuration.GetSection("ApiDocumentation").Get<ApiDocumentationOptions>()??new();
        // Narrow branch before fallback authorization: disabled documentation always means 404.
        app.MapWhen(context=>context.Request.Path.StartsWithSegments("/swagger"),branch=>
        {
            if(!settings.Allowed(app.Environment)) {branch.Run(context=>{context.Response.StatusCode=404;return Task.CompletedTask;});return;}
            branch.Use(async(context,next)=>
            {
                if(context.Request.Path=="/swagger/session-interceptor.js")
                {
                    context.Response.ContentType="text/javascript; charset=utf-8";
                    context.Response.Headers.CacheControl="no-store";
                    await context.Response.SendFileAsync(Path.Combine(app.Environment.ContentRootPath,"wwwroot/swagger-ui/session-interceptor.js"));return;
                }
                await next(context);
            });
            branch.UseSwagger();
            branch.UseSwaggerUI(options=>
            {
                options.SwaggerEndpoint("./v1/swagger.json","BTS Office Employee API v1");
                options.DocumentTitle="BTS Office Employee API";
                options.InjectJavascript("./session-interceptor.js");
                options.ConfigObject.ValidatorUrl=null;
                options.ConfigObject.PersistAuthorization=false;
                options.UseRequestInterceptor("function(request) { return window.ptsDocumentationIntercept(request); }");
            });
            branch.Run(context=>{context.Response.StatusCode=404;return Task.CompletedTask;});
        });
    }
}
