using CodeGenerator.Api;
using CodeGenerator.Api.Services;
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

// Feature modules own their internal dependency registrations.
// Compatibility registration remains behind the generation module.
builder.Services.AddInfrastructure();
builder.Services.AddWorkspace(builder.Configuration);
builder.Services.AddMetadata();
builder.Services.AddDesigner();
builder.Services.AddCodeGeneration(builder.Environment.ContentRootPath);
builder.Services.AddChangeManagement();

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
