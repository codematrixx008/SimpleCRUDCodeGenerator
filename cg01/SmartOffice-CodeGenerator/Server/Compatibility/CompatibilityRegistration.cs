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

internal static class CompatibilityRegistration
{
    internal static IServiceCollection AddCompatibility(this IServiceCollection services)
    {
        services.AddScoped<Ac01GenerationModeFilter>();
        services.AddScoped<FormSchemaReadRepository>();
        services.AddSingleton<TemplateRepository>();
        services.AddSingleton<ITemplateEngine, ScribanTemplateEngine>();
        services.AddSingleton<TargetContractProvider>();
        services.AddSingleton<FormFieldResolver>();
        services.AddSingleton<FormSchemaResolver>();
        services.AddSingleton<FormSchemaValidator>();
        services.AddSingleton<GenerationPlanner>();
        services.AddSingleton<FormSchemaRenderer>();
        services.AddScoped<GenerationService>();
        services.AddScoped<DesignComponentGenerationService>();
        services.AddSingleton<FormTsxTargetProvider>();
        services.AddSingleton<FormTsxResolver>();
        services.AddSingleton<FormTsxRenderer>();
        services.AddScoped<FormTsxGenerationService>();
        services.AddSingleton<TypeScriptModelTargetProvider>();
        services.AddSingleton<TypeScriptModelResolver>();
        services.AddSingleton<TypeScriptModelRenderer>();
        services.AddScoped<TypeScriptModelGenerationService>();
        services.AddSingleton<ReactListTargetProvider>();
        services.AddSingleton<ReactListResolver>();
        services.AddSingleton<ReactListRenderer>();
        services.AddScoped<ReactListGenerationService>();
        services.AddSingleton<ReactDetailResolver>();
        services.AddSingleton<ReactDetailRenderer>();
        services.AddScoped<ReactDetailGenerationService>();
        services.AddSingleton<CodeGenerator.Api.Generation.Contracts.ReviewedArtifactCatalog>();
        services.AddSingleton<ReviewedModuleRenderer>();
        services.AddSingleton<ModuleFieldContractResolver>();
        services.AddScoped<ModuleArtifactService>();
        services.AddSingleton<SqlPhysicalContractProvider>();
        services.AddSingleton<SqlGenerationResolver>();
        services.AddSingleton<SqlGenerationRenderer>();
        services.AddScoped<SqlGenerationService>();
        services.AddScoped<ProjectGenerationService>();
        return services;
    }
}
