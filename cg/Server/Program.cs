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

var builder = WebApplication.CreateBuilder(args);

// HTTP services and API documentation.
builder.Services.AddControllers(options => options.Filters.Add<DesignerSchemaPrerequisiteFilter>());
builder.Services.AddProblemDetails();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "SmartOffice Code Generator API",
        Version = "v1",
        Description = "Application metadata management and transactional Designer persistence."
    });
});

// Database access. Each repository operation owns its connection.
builder.Services.AddSingleton<DbConnectionFactory>();
builder.Services.AddScoped<AppTablesRepository>();
builder.Services.AddScoped<AppColumnsRepository>();
builder.Services.AddScoped<AppChoiceGroupCatalogReader>();
builder.Services.AddScoped<Ac01GenerationModeFilter>();
builder.Services.AddScoped<MetadataWriteRepository>();
builder.Services.AddScoped<MetadataWriteFilter>();
builder.Services.AddScoped<DesignerReadRepository>();
builder.Services.AddScoped<FormSchemaReadRepository>();
builder.Services.AddScoped<CodeGenerator.Api.CodeGeneration.Metadata.GenerationMetadataReader>();
builder.Services.AddSingleton(new CodeGenerator.Api.CodeGeneration.Engine.ModuleCodeGenerator(builder.Environment.ContentRootPath));
builder.Services.AddScoped<DesignerRepository>();
builder.Services.AddScoped<DesignerSchemaValidator>();
builder.Services.AddScoped<DesignerService>();

// Shared generation infrastructure; no target project writes.
builder.Services.AddSingleton<TemplateRepository>();
builder.Services.AddSingleton<ITemplateEngine, ScribanTemplateEngine>();
builder.Services.AddSingleton<TargetContractProvider>();
builder.Services.AddSingleton<BaselineSourceReader>();
builder.Services.AddSingleton<FormFieldResolver>();
builder.Services.AddSingleton<FormSchemaResolver>();
builder.Services.AddSingleton<FormSchemaValidator>();
builder.Services.AddSingleton<GenerationPlanner>();
builder.Services.AddSingleton<FormSchemaRenderer>();
builder.Services.AddSingleton<GeneratedSourceValidator>();
builder.Services.AddScoped<GenerationService>();
builder.Services.AddScoped<DesignComponentGenerationService>();
builder.Services.AddSingleton<FormTsxTargetProvider>();
builder.Services.AddSingleton<FormTsxResolver>();
builder.Services.AddSingleton<FormTsxRenderer>();
builder.Services.AddScoped<FormTsxGenerationService>();
builder.Services.AddSingleton<TypeScriptModelTargetProvider>();
builder.Services.AddSingleton<TypeScriptModelResolver>();
builder.Services.AddSingleton<TypeScriptModelRenderer>();
builder.Services.AddScoped<TypeScriptModelGenerationService>();
builder.Services.AddSingleton<ReactListTargetProvider>();
builder.Services.AddSingleton<ReactListResolver>();
builder.Services.AddSingleton<ReactListRenderer>();
builder.Services.AddScoped<ReactListGenerationService>();
builder.Services.AddSingleton<ReactDetailResolver>();
builder.Services.AddSingleton<ReactDetailRenderer>();
builder.Services.AddScoped<ReactDetailGenerationService>();

builder.Services.AddSingleton<CodeGenerator.Api.Generation.Contracts.ReviewedArtifactCatalog>();
builder.Services.AddSingleton<ReviewedModuleRenderer>();
builder.Services.AddSingleton<ModuleFieldContractResolver>();
builder.Services.AddScoped<ModuleArtifactService>();
builder.Services.AddSingleton<SqlPhysicalContractProvider>();
builder.Services.AddSingleton<SqlGenerationResolver>();
builder.Services.AddSingleton<SqlGenerationRenderer>();
builder.Services.AddScoped<SqlGenerationService>();
builder.Services.AddScoped<ProjectGenerationService>();
builder.Services.AddSingleton<WorkspacePathValidator>();
builder.Services.AddSingleton<ProjectSkeletonProvider>();
builder.Services.AddSingleton<WorkspaceStore>();
builder.Services.AddSingleton<CodeGenerator.Api.Bootstrap.BootstrapOperationStore>();
builder.Services.AddSingleton<CodeGenerator.Api.Bootstrap.BootstrapRollback>();
builder.Services.AddSingleton<CodeGenerator.Api.Bootstrap.BootstrapPublication>();
builder.Services.AddSingleton<CodeGenerator.Api.Bootstrap.BootstrapOperationRunner>();
builder.Services.AddHostedService<CodeGenerator.Api.Bootstrap.BootstrapOperationRunner>(services => services.GetRequiredService<CodeGenerator.Api.Bootstrap.BootstrapOperationRunner>());
builder.Services.AddSingleton<CodeGenerator.Api.Bootstrap.BootstrapLifecycleService>();
builder.Services.AddSingleton<WorkspaceService>();
builder.Services.AddSingleton<LocalWorkspaceSetupService>();
builder.Services.AddScoped<WorkspaceAccessFilter>();
builder.Services.AddSingleton<WorkspaceFileIndex>();
builder.Services.AddSingleton<WorkspaceSourceReader>();
builder.Services.AddSingleton<WorkspaceManifestStore>();
builder.Services.AddSingleton<GeneratedSnapshotStore>();
builder.Services.AddSingleton<ThreeWayComparisonService>();
builder.Services.AddSingleton(WorkspaceCapacityLimits.Read(builder.Configuration));
builder.Services.AddSingleton<WorkspacePreviewCache>();
builder.Services.AddSingleton<CodeGenerator.Api.Output.Validators.WorkspaceSourceValidator>();
builder.Services.AddScoped<IWorkspaceGenerationSource, WorkspaceGenerationSource>();
builder.Services.AddScoped<CodeGenerator.Api.CodeGeneration.Output.FreshWorkspaceLifecycle>();
builder.Services.AddScoped<WorkspacePreviewService>();
builder.Services.AddScoped<DepartmentWorkspaceApplyService>();
builder.Services.AddSingleton<WorkspaceLockManager>();
builder.Services.AddSingleton<CodeGenerator.Api.Output.Writers.WorkspaceTransactionJournal>();
builder.Services.AddSingleton<CodeGenerator.Api.Output.Writers.WorkspaceBackupService>();
builder.Services.AddSingleton<CodeGenerator.Api.Output.Writers.WorkspaceTransactionExecutor>();
builder.Services.AddScoped<CodeGenerator.Api.Output.Writers.WorkspaceChangeApplyService>();
builder.Services.AddScoped<CodeGenerator.Api.Output.Writers.WorkspaceRollbackService>();
builder.Services.AddScoped<WorkspaceRegistryService>();
builder.Services.AddSingleton<CodeGenerator.Api.Generation.Discovery.TargetProjectScanner>();
builder.Services.AddSingleton<CodeGenerator.Api.Output.Writers.GeneratedProjectZipWriter>();

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins")
    .Get<string[]>() ?? Array.Empty<string>();

builder.Services.AddCors(options =>
{
    options.AddPolicy("Designer", policy =>
    {
        policy.WithOrigins(allowedOrigins)
            .WithMethods("GET", "POST", "PUT")
            .AllowAnyHeader();
    });
});

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/swagger/v1/swagger.json", "Code Generator API v1");
    });
}

app.UseCors("Designer");
app.MapControllers();
app.Run();
