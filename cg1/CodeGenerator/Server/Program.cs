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
        Title = "SmartOffice Code Generator V2 API",
        Version = "v1",
        Description = "Metadata management, Designer persistence and private Standard CRUD generation."
    });
});

// Feature modules own their internal dependency registrations.
builder.Services.AddInfrastructure();
builder.Services.AddMetadata();
builder.Services.AddDesigner();
builder.Services.AddCoreGeneration(builder.Environment.ContentRootPath);

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins")
    .Get<string[]>() ?? Array.Empty<string>();

builder.Services.AddCors(options =>
{
    options.AddPolicy("MetadataLocal", policy =>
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
        options.SwaggerEndpoint("/swagger/v1/swagger.json", "Code Generator V2 API v1");
    });
}

app.UseCors("MetadataLocal");
app.MapControllers();
app.Run();
