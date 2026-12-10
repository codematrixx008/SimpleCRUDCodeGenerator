using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Api;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;

namespace CodeGenerator.Api;

internal static class CodeGenerationRegistration
{
    internal static IServiceCollection AddCoreGeneration(this IServiceCollection services, string serverRoot)
    {
        services.AddScoped<GenerationMetadataReader>();
        services.AddScoped<ProjectCodeGenerator>();
        services.AddSingleton(new ModuleCodeGenerator(serverRoot));
        services.AddSingleton(new PrivateOutputWriter(serverRoot));
        services.AddSingleton(new GeneratedOutputReader(serverRoot));
        services.AddScoped<GeneratedOutputLocalReadFilter>();
        return services;
    }
}
