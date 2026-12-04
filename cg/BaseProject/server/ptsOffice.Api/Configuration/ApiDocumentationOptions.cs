namespace ptsOffice.Api.Configuration;
public sealed class ApiDocumentationOptions
{
    public bool Enabled { get; set; }
    public bool Allowed(IHostEnvironment environment) => Enabled && (environment.IsDevelopment() || environment.IsEnvironment("Test"));
}
