using CodeGenerator.Api.Repositories;
using CodeGenerator.Api.Services.Designer;
namespace CodeGenerator.Api;
internal static class DesignerRegistration
{
    internal static IServiceCollection AddDesigner(this IServiceCollection services)
    {
        services.AddScoped<DesignerReadRepository>();
        services.AddScoped<DesignerRepository>();
        services.AddScoped<DesignerSchemaValidator>();
        services.AddScoped<DesignerService>();
        return services;
    }
}
