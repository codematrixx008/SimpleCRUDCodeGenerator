using CodeGenerator.Api.Repositories;
using CodeGenerator.Api.Services;

namespace CodeGenerator.Api;

internal static class MetadataRegistration
{
    internal static IServiceCollection AddMetadata(this IServiceCollection services)
    {
        services.AddScoped<AppTablesRepository>();
        services.AddScoped<AppColumnsRepository>();
        services.AddScoped<AppChoiceGroupCatalogReader>();
        services.AddScoped<MetadataWriteRepository>();
        services.AddScoped<MetadataWriteFilter>();
        return services;
    }
}
