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

internal static class ChangeManagementRegistration
{
    internal static IServiceCollection AddChangeManagement(this IServiceCollection services)
    {
        services.AddSingleton<WorkspacePreviewCache>();
        services.AddSingleton<BaselineSourceReader>();
        services.AddSingleton<WorkspaceManifestStore>();
        services.AddSingleton<GeneratedSnapshotStore>();
        services.AddSingleton<ThreeWayComparisonService>();
        services.AddSingleton<CodeGenerator.Api.Output.Validators.WorkspaceSourceValidator>();
        services.AddScoped<CodeGenerator.Api.CodeGeneration.Output.FreshWorkspaceLifecycle>();
        services.AddScoped<CodeGenerator.Api.CodeGeneration.Output.GenerationOnlyOutputLifecycle>();
        services.AddScoped<WorkspacePreviewService>();
        services.AddScoped<DepartmentWorkspaceApplyService>();
        services.AddSingleton<CodeGenerator.Api.Output.Writers.WorkspaceTransactionJournal>();
        services.AddSingleton<CodeGenerator.Api.Output.Writers.WorkspaceBackupService>();
        services.AddSingleton<CodeGenerator.Api.Output.Writers.WorkspaceTransactionExecutor>();
        services.AddScoped<CodeGenerator.Api.Output.Writers.WorkspaceChangeApplyService>();
        services.AddScoped<CodeGenerator.Api.Output.Writers.WorkspaceRollbackService>();
        services.AddScoped<WorkspaceRegistryService>();
        services.AddSingleton<CodeGenerator.Api.Generation.Discovery.TargetProjectScanner>();
        services.AddSingleton<CodeGenerator.Api.Output.Writers.GeneratedProjectZipWriter>();
        services.AddSingleton<CodeGenerator.Api.CodeGeneration.Output.WorkspaceGenerationPreview>();
        return services;
    }
}
