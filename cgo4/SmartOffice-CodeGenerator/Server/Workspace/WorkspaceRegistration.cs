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

internal static class WorkspaceServiceRegistration
{
    internal static IServiceCollection AddWorkspace(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddSingleton<WorkspacePathValidator>();
        services.AddSingleton<ProjectSkeletonProvider>();
        services.AddSingleton<WorkspaceStore>();
        services.AddSingleton<WorkspaceOutputActions>();
        services.AddSingleton<CodeGenerator.Api.Bootstrap.BootstrapOperationStore>();
        services.AddSingleton<CodeGenerator.Api.Bootstrap.BootstrapRollback>();
        services.AddSingleton<CodeGenerator.Api.Bootstrap.BootstrapPublication>();
        services.AddSingleton<CodeGenerator.Api.Bootstrap.BootstrapOperationRunner>();
        services.AddHostedService<CodeGenerator.Api.Bootstrap.BootstrapOperationRunner>(provider => provider.GetRequiredService<CodeGenerator.Api.Bootstrap.BootstrapOperationRunner>());
        services.AddSingleton<CodeGenerator.Api.Bootstrap.BootstrapLifecycleService>();
        services.AddSingleton<WorkspaceService>();
        services.AddSingleton<LocalWorkspaceSetupService>();
        services.AddScoped<WorkspaceAccessFilter>();
        services.AddSingleton<WorkspaceFileIndex>();
        services.AddSingleton<WorkspaceSourceReader>();
        services.AddSingleton(WorkspaceCapacityLimits.Read(configuration));
        services.AddSingleton<WorkspaceLockManager>();
        return services;
    }
}
