using CodeGenerator.Api.Projects;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Generation.Validators;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Validators;
using CodeGenerator.Api.Templating;
using CodeGenerator.Api.Data;
using CodeGenerator.Api.Repositories;
using CodeGenerator.Api.Services;
using CodeGenerator.Api.Services.Designer;
using Microsoft.OpenApi.Models;

namespace CodeGenerator.Api;

internal static class CodeGenerationRegistration
{
    internal static IServiceCollection AddCodeGeneration(this IServiceCollection services, string contentRootPath)
    {
        services.AddScoped<CodeGenerator.Api.CodeGeneration.Metadata.GenerationMetadataReader>();
        services.AddSingleton(new CodeGenerator.Api.CodeGeneration.Engine.ModuleCodeGenerator(contentRootPath));
        services.AddSingleton<GeneratedSourceValidator>();
        services.AddScoped<IWorkspaceGenerationSource, WorkspaceGenerationSource>();
        services.AddCompatibility();
        return services;
    }
}
