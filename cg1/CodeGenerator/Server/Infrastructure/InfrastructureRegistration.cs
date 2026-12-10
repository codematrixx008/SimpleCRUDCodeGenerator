using CodeGenerator.Api.Data;

namespace CodeGenerator.Api;

internal static class InfrastructureRegistration
{
    internal static IServiceCollection AddInfrastructure(this IServiceCollection services)
    {
        services.AddSingleton<DbConnectionFactory>();
        return services;
    }
}
