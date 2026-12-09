using ptsOffice.Api.Infrastructure.OpenApi;
using ptsOffice.Api.Infrastructure.Files;
using Dapper;
using ptsOffice.Api.Modules.Documents;
using ptsOffice.Api.Modules.Notes;
using ptsOffice.Api.Modules.Notifications;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using ptsOffice.Api.Modules.Auth;
using ptsOffice.Api.Services.Email;
using ptsOffice.Api.Modules.Settings;
using System.Globalization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Localization;
using ptsOffice.Api.Localization;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Shared.Application;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Modules.Addresses;
using ptsOffice.Api.Modules.AppChoices;
using ptsOffice.Api.Modules.AppChoicesGroups;
using ptsOffice.Api.Modules.Employees;
using ptsOffice.Api.Shared.Application.ReferenceValidation;
using ptsOffice.Api.Modules.EntityTypes;
using ptsOffice.Api.Modules.PhoneNumbers;

using ptsOffice.Api.Modules.Departments;
using ptsOffice.Api.Modules.Users;
using ptsOffice.Api.Modules.Roles;

using ptsOffice.Api.Modules.Skills;

using ptsOffice.Api.Modules.Countries;

using ptsOffice.Api.Modules.States;

using ptsOffice.Api.Modules.Cities;

var maintenance = args.FirstOrDefault() is "--seed-demo-users" or "--bootstrap-user" or "--resend-activation";
var purgeLogs = args.FirstOrDefault() == "--purge-logs";
var notificationMaintenance = args.FirstOrDefault()?.StartsWith("--notification-", StringComparison.Ordinal) == true;
var builder = WebApplication.CreateBuilder(maintenance || purgeLogs || notificationMaintenance ? [] : args);
ApplicationIdentity applicationIdentity;
try
{
    applicationIdentity = ApplicationIdentity.FromConfiguration(builder.Configuration);
}
catch (InvalidOperationException ex)
{
    Console.Error.WriteLine(ex.Message);
    Environment.ExitCode = 1;
    return;
}
builder.Services.AddSingleton(applicationIdentity);
if (notificationMaintenance) builder.Logging.ClearProviders();
// .NET 8's handler middleware logs raw exceptions before calling IExceptionHandler.
// Our handler owns the sanitized exception event; suppress only that duplicate source.
builder.Logging.AddFilter("Microsoft.AspNetCore.Diagnostics.ExceptionHandlerMiddleware", LogLevel.None);
builder.Services.AddControllers();
builder.AddApplicationDocumentation();
builder.Services.AddSingleton<UiLanguageCatalog>();
builder.Services.AddLocalization(options => options.ResourcesPath = "Resources");
builder.Services.AddOptions<AuthSessionOptions>()
    .Bind(builder.Configuration.GetSection(AuthSessionOptions.Section))
    .Validate(options => options.IsValid(), "Auth:Session requires positive whole-second windows and an absolute limit at least as long as each window.")
    .ValidateOnStart();
builder.Services.AddScoped<ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogsAccess>();
builder.Services.AddScoped<ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogContexts>();
builder.Services.AddScoped<ptsOffice.Api.Modules.ApplicationLogs.IApplicationLogRepository, ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogRepository>();
builder.Services.AddScoped<ptsOffice.Api.Modules.ApplicationLogs.IApplicationLogService, ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogService>();
builder.Services.AddScoped<AccountRepository>();
builder.Services.AddScoped<IAccountRepository>(sp => sp.GetRequiredService<AccountRepository>());
builder.Services.AddScoped<IAuthSessionStore>(sp => sp.GetRequiredService<AccountRepository>());
builder.Services.AddScoped<IPasswordCredentials, IdentityPasswordCredentials>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddOptions<AuthSessionUiOptions>().Bind(builder.Configuration.GetSection("Auth:SessionUi"))
    .Validate(value=>value.IsValid(),"Auth:SessionUi limits are invalid.").ValidateOnStart();
builder.Services.AddScoped<IAccountPreferenceRepository, AccountPreferenceRepository>();
builder.Services.AddScoped<AccountPreferenceWriteParser>();
builder.Services.AddScoped<IAccountPreferenceService, AccountPreferenceService>();
builder.Services.AddScoped<IUserLanguageService, UserLanguageService>();
builder.Services.AddScoped<INotificationRepository, NotificationRepository>();
builder.Services.AddSingleton(new NotificationModuleScope(builder.Configuration));
builder.Services.AddSingleton(builder.Configuration.GetValue("Notifications:HrmsAudienceEnabled", false)
    ? EmployeeNotificationAudience.Create() : new NotificationAudienceRules());
builder.Services.AddScoped<NotificationActions>();
builder.Services.AddScoped<INotificationInboxStore>(sp => sp.GetRequiredService<NotificationActions>());
builder.Services.AddScoped<INotificationInboxService, NotificationInboxService>();
builder.Services.AddSingleton(new NotificationPolicy(builder.Configuration));
builder.Services.AddScoped<NotificationSchedule>();
builder.Services.AddScoped<NotificationOperations>();
builder.Services.AddScoped<INotificationPublishingOperations>(sp => sp.GetRequiredService<NotificationOperations>());
builder.Services.AddScoped<INotificationOperationsStatus>(sp => sp.GetRequiredService<NotificationOperations>());
builder.Services.AddScoped<INotificationOperationsService, NotificationOperationsService>();
builder.Services.AddScoped<NotificationSubscriptions>();
builder.Services.AddScoped<INotificationPushSubscriptions>(sp => sp.GetRequiredService<NotificationSubscriptions>());
builder.Services.AddScoped<INotificationPushService, NotificationPushService>();
builder.Services.AddScoped<NotificationWebPush>();
builder.Services.AddHttpClient("NotificationWebPush")
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false })
    .RemoveAllLoggers();
builder.Services.AddHostedService<NotificationScheduler>();
builder.Services.AddHostedService<NotificationSignalRelay>();
builder.Services.AddSingleton<NotificationConnections>();
builder.Services.AddHostedService<NotificationDispatcher>();
builder.Services.AddSignalR(options => options.MaximumReceiveMessageSize = 4096);
builder.Services.AddScoped<AccountActivationService>();
builder.Services.AddScoped<IAccountActivationDelivery>(sp => sp.GetRequiredService<AccountActivationService>());
builder.Services.AddScoped<IAccountMaintenanceService, AccountMaintenanceService>();
builder.Services.AddOptions<EmailOptions>()
    .Bind(builder.Configuration.GetSection("Email"))
    .PostConfigure(options => LegacyActivationEmailSettings.ApplyToGeneral(options, builder.Configuration));
builder.Services.AddSingleton<IEmailService, SmtpEmailService>();
builder.Services.AddScoped<IPasswordHasher<string>, PasswordHasher<string>>();
builder.Services.AddAntiforgery(options =>
{
    options.HeaderName = "X-CSRF-Token";
    options.Cookie.Name = "PTS.Office.Employee.Antiforgery";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
});
builder.Services.AddSingleton<CredentialEnvelopeService>();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("NotificationConnection", context => RateLimitPartition.GetFixedWindowLimiter(
        context.User.FindFirst("pts_user_id")?.Value ?? context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 48, Window = TimeSpan.FromMinutes(1) }));
    options.AddPolicy("ClientDiagnostics", context => RateLimitPartition.GetFixedWindowLimiter(
        context.User.FindFirst("pts_user_id")?.Value ?? context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));
    options.AddPolicy("CredentialChallenge", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown", _ => new FixedWindowRateLimiterOptions
        { PermitLimit = 40, Window = TimeSpan.FromMinutes(1) }));
    options.AddPolicy("AccountAuthentication", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown", _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 20,
            Window = TimeSpan.FromMinutes(1)
        }));
});
builder.Services.AddAuthentication(AuthSession.Scheme).AddCookie(AuthSession.Scheme, options =>
{
    options.Cookie.Name = "PTS.Office.Employee.Session";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
    options.SlidingExpiration = false;
    options.Events.OnValidatePrincipal = AuthSession.CheckPrincipal;
    options.Events.OnRedirectToLogin = context => { context.Response.StatusCode = 401; return Task.CompletedTask; };
    options.Events.OnRedirectToAccessDenied = context => { context.Response.StatusCode = 403; return Task.CompletedTask; };
}).AddJwtBearer(options =>
{
    options.Authority = builder.Configuration["LocalizationAuth:Authority"];
    options.Audience = builder.Configuration["LocalizationAuth:Audience"];
    options.MapInboundClaims = false;
    options.TokenValidationParameters.RoleClaimType = "roles";
});
builder.Services.AddAuthorization(options =>
{
    options.FallbackPolicy = new AuthorizationPolicyBuilder(AuthSession.Scheme).RequireAuthenticatedUser().Build();
    options.AddPolicy("AppChoiceTranslationAdmin", policy => policy.AddAuthenticationSchemes(JwtBearerDefaults.AuthenticationScheme)
        .RequireAuthenticatedUser().RequireRole("LocalizationAdmin"));
    options.AddPolicy("Account", policy => policy.AddAuthenticationSchemes(AuthSession.Scheme, JwtBearerDefaults.AuthenticationScheme)
        .RequireAuthenticatedUser());
});

builder.Services.AddExceptionHandler<ApiExceptionHandler>();
builder.Services.AddProblemDetails();
builder.Services.AddHttpContextAccessor();
builder.Services.AddOptions<UtilLogOptions>()
    .Bind(builder.Configuration.GetSection(UtilLogOptions.Section))
    .Validate(value => value.IsValid(), "ApplicationLogging contains invalid limits.")
    .ValidateOnStart();
builder.Services.AddSingleton<IApplicationLogWriter, SqlApplicationLogWriter>();
builder.Services.AddSingleton<IFallbackFileLogWriter, FallbackFileLogWriter>();
builder.Services.AddSingleton<IUtilLog, UtilLog>();
builder.Services.AddOptions<GridQueryOptions>()
    .Bind(builder.Configuration.GetSection("GridQuery"))
    .Validate(options => options.IsValid(), "Invalid GridQuery configuration or SQL safety limits.")
    .ValidateOnStart();
builder.Services.AddSingleton<ptsOffice.Api.Modules.Grids.GridMetadataCache>();
builder.Services.AddSingleton<SqlConnectionFactory>();
// AR-02 pilot: shared scoped database executor; legacy session overload remains for other modules.
builder.Services.AddScoped<DbExecutor>();
// V6 staged central read path; controller is disabled unless explicitly enabled.
builder.Services.AddScoped<ptsOffice.Api.Modules.DropdownOptions.IDropdownOptionsRepository, ptsOffice.Api.Modules.DropdownOptions.DropdownOptionsRepository>();
builder.Services.AddScoped<ptsOffice.Api.Modules.DropdownOptions.DropdownOptionsQueryService>();
builder.Services.AddSingleton<AppChoiceReferenceValidator>();
builder.Services.AddSingleton<EmployeeProfileFileReferenceValidator>();
builder.Services.AddSingleton<LocationHierarchyValidator>();
// Opt-in coordinated writes; existing repositories keep their current transaction owner.
builder.Services.AddScoped<IWriteExecutor>(sp => sp.GetRequiredService<DbExecutor>());
builder.Services.AddScoped<IRelatedRecordRepository, RelatedRecordRepository>();
builder.Services.AddScoped<IRelatedListRepository, RelatedListRepository>();
builder.Services.AddScoped<IPhoneRepository, PhoneRepository>();
builder.Services.AddScoped<IPhoneService, PhoneService>();
builder.Services.AddScoped<IAddressRepository, AddressRepository>();
builder.Services.AddScoped<IAddressService, AddressService>();
builder.Services.AddScoped<IAppChoiceRepository, AppChoiceRepository>();
builder.Services.AddScoped<IAppChoiceService, AppChoiceService>();
builder.Services.AddScoped<IAppChoiceTranslationRepository, AppChoiceTranslationRepository>();
builder.Services.AddScoped<IAppChoiceTranslationService, AppChoiceTranslationService>();
builder.Services.AddScoped<IAppChoiceGroupRepository, AppChoiceGroupRepository>();
builder.Services.AddScoped<IAppChoiceGroupService, AppChoiceGroupService>();
builder.Services.AddScoped<IEntityTypeRepository, EntityTypeRepository>();
builder.Services.AddScoped<ptsOffice.Api.Modules.EntityTypes.IEntityTypeService, ptsOffice.Api.Modules.EntityTypes.EntityTypeService>();
// Application-owned query boundary; avoid direct SQL in HTTP controllers.
builder.Services.AddScoped<ptsOffice.Api.Modules.Toolbar.IToolbarRepository, ptsOffice.Api.Modules.Toolbar.ToolbarRepository>();
builder.Services.AddScoped<ptsOffice.Api.Modules.Toolbar.IToolbarService, ptsOffice.Api.Modules.Toolbar.ToolbarService>();
builder.Services.AddScoped<IDatabaseReadinessProbe, SqlDatabaseReadinessProbe>();
builder.Services.AddScoped<IDepartmentRepository, DepartmentRepository>();
builder.Services.AddScoped<ptsOffice.Api.Modules.Departments.IDepartmentService, ptsOffice.Api.Modules.Departments.DepartmentService>();
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<UserService>();
builder.Services.AddScoped<IUserSecurityRepository, UserSecurityRepository>();
builder.Services.AddScoped<IUserRoleRepository, UserRoleRepository>();
builder.Services.AddScoped<IUserRoleService, UserRoleService>();
builder.Services.AddScoped<UserSecurityService>();
builder.Services.AddScoped<IUserSecurityService>(sp => sp.GetRequiredService<UserSecurityService>());
builder.Services.AddScoped<IAccountRecoveryRepository, AccountRecoveryRepository>();
builder.Services.AddScoped<AccountRecoveryService>();
builder.Services.AddScoped<IAccountRecoveryRequests>(sp => sp.GetRequiredService<AccountRecoveryService>());
builder.Services.AddHostedService<AccountRecoveryWorker>();
builder.Services.AddOptions<AuthLockoutOptions>().Bind(builder.Configuration.GetSection("Auth:Lockout"))
    .Validate(value => value.IsValid(), "Auth:Lockout requires 2..20 attempts and 1..1440 minutes.").ValidateOnStart();
builder.Services.AddScoped<IRoleRepository, RoleRepository>();
builder.Services.AddScoped<IRoleService, RoleService>();
builder.Services.AddScoped<UserManagementAccess>();
builder.Services.AddScoped<ISkillRepository, SkillRepository>();
builder.Services.AddScoped<ISkillService, SkillService>();
builder.Services.AddScoped<ICountryRepository, CountryRepository>();
builder.Services.AddScoped<ICountryService, CountryService>();
builder.Services.AddScoped<IStateRepository, StateRepository>();
builder.Services.AddScoped<IStateService, StateService>();
builder.Services.AddScoped<ICityRepository, CityRepository>();
builder.Services.AddScoped<ICityService, CityService>();
builder.Services.AddScoped<IEmployeeRepository, EmployeeRepository>();
builder.Services.AddScoped<IEmployeeAccountProvisioning, EmployeeAccountProvisioning>();
builder.Services.AddScoped<EmployeeAccountLink>();
builder.Services.AddScoped<IAccountClaimContributor>(sp => sp.GetRequiredService<EmployeeAccountLink>());
builder.Services.AddScoped<IEmployeeService, EmployeeService>();
builder.Services.AddScoped<IEmployeeFileRecords, EmployeeFileRecords>();
builder.Services.AddScoped<IEmployeeFileService, EmployeeFileService>();
builder.Services.AddScoped<FileAssetStorage>();
builder.Services.AddScoped<ptsOffice.Api.Shared.Application.IFileAssetAvailability>(sp => sp.GetRequiredService<FileAssetStorage>());
builder.Services.AddScoped<IFileAssetCleanupRepository, FileAssetCleanupRepository>();
builder.Services.AddScoped<FileAssetCleanupService>();
builder.Services.AddOptions<FileCleanupOptions>().Bind(builder.Configuration.GetSection("EmployeeFiles:Cleanup"))
    .Validate(value=>value.IsValid(),"EmployeeFiles:Cleanup limits are invalid.").ValidateOnStart();
builder.Services.AddHostedService<FileAssetCleanupWorker>();
builder.Services.AddScoped<IEntityOwnerAccessPolicy, EmployeeOwnerAccessPolicy>();
builder.Services.AddScoped<EntityOwnerAccess>();
builder.Services.AddScoped<IDocumentRepository, DocumentRepository>();
builder.Services.AddScoped<IDocumentService, DocumentService>();
builder.Services.AddOptions<FileLifecycleOptions>().Bind(builder.Configuration.GetSection("EmployeeFiles:Lifecycle")).Validate(value=>value.IsValid(),"File restore window must be 1..365 days.").ValidateOnStart();
builder.Services.AddScoped<INoteRepository, NoteRepository>();
builder.Services.AddScoped<INoteService, NoteService>();
builder.Services.AddScoped<ptsOffice.Api.Modules.Grids.GridRepository>();
builder.Services.AddScoped<ptsOffice.Api.Modules.Grids.IGridRepository>(sp => sp.GetRequiredService<ptsOffice.Api.Modules.Grids.GridRepository>());
builder.Services.AddScoped<ptsOffice.Api.Modules.Grids.IGridExportReader>(sp => sp.GetRequiredService<ptsOffice.Api.Modules.Grids.GridRepository>());
builder.Services.AddScoped<ptsOffice.Api.Modules.Grids.IGridQueryService, ptsOffice.Api.Modules.Grids.GridQueryService>();
builder.Services.AddScoped<ptsOffice.Api.Modules.Exports.IGridExportRowSource, ptsOffice.Api.Modules.Exports.GridExportRowSource>();
builder.Services.AddScoped<ptsOffice.Api.Modules.Exports.GridExportService>();
builder.Services.AddScoped<ptsOffice.Api.Modules.Grids.IGridPreferenceRepository, ptsOffice.Api.Modules.Grids.GridPreferenceRepository>();
builder.Services.AddScoped<ptsOffice.Api.Modules.Grids.IGridPreferenceService, ptsOffice.Api.Modules.Grids.GridPreferenceService>();
builder.Services.AddCors(options=>options.AddPolicy("Client",policy=>policy.WithOrigins(
    builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()??[]).AllowAnyHeader().AllowAnyMethod().AllowCredentials().WithExposedHeaders("Content-Disposition", "X-Request-ID", "X-PTS-Session-Expires", "X-PTS-Session-Absolute", "X-PTS-Session-Server", "X-Preference-Account")));
var app = builder.Build();
app.Services.GetRequiredService<IFallbackFileLogWriter>().Cleanup();
if (purgeLogs)
{
    var logger = app.Services.GetRequiredService<IUtilLog>();
    using var operation = logger.BeginOperation();
    try
    {
        var settings = app.Services.GetRequiredService<Microsoft.Extensions.Options.IOptions<UtilLogOptions>>().Value;
        await using var connection = app.Services.GetRequiredService<SqlConnectionFactory>().Create();
        await DbCommandAdapter.ForOwnedConnection(connection, null, CancellationToken.None, 30).ExecuteAsync("dbo.USP_ApplicationLogs_Purge", new { Application = applicationIdentity.Code, RetentionDays = settings.DatabaseRetentionDays }, commandType: System.Data.CommandType.StoredProcedure);
        await logger.InformationAsync("Application", "PurgeLogs", "Application log retention batch completed.");
    }
    catch (Exception ex)
    {
        await logger.ErrorAsync("Application", "PurgeLogs", "Log retention batch failed.", ex);
        Environment.ExitCode = 1;
    }
    return;
}
if (notificationMaintenance)
{
    try { await NotificationMaintenance.Run(app, args); }
    catch (Exception error)
    {
        Console.Error.WriteLine(error is ApiProblem ? error.Message : "Notification maintenance failed. Verify command input and database availability.");
        Environment.ExitCode = 1;
    }
    return;
}
if (maintenance)
{
    using var operation = app.Services.GetRequiredService<IUtilLog>().BeginOperation();
    try { await AuthSession.RunMaintenance(app, args); }
    catch (Exception ex)
    {
        await app.Services.GetRequiredService<IUtilLog>().ErrorAsync("Application", "Maintenance", "Maintenance operation failed.", ex);
        throw;
    }
    return;
}
app.UseMiddleware<ApiRequestLoggingMiddleware>();
app.UseExceptionHandler();
app.UseApplicationDocumentation();
app.UseCors("Client");
app.UseWebSockets();
var uiLanguages = app.Services.GetRequiredService<UiLanguageCatalog>().Codes.Select(CultureInfo.GetCultureInfo).ToArray();
app.UseRequestLocalization(new RequestLocalizationOptions
{
    DefaultRequestCulture = new RequestCulture("en"),
    SupportedCultures = [CultureInfo.GetCultureInfo("en")],
    SupportedUICultures = uiLanguages,
    RequestCultureProviders = [new AcceptLanguageHeaderRequestCultureProvider()],
});
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.Use(async (context, next) =>
{
    var request = context.Request;
    if (request.Path.StartsWithSegments("/api/notifications/hub") && context.WebSockets.IsWebSocketRequest
        && request.Headers.Origin.ToString() is { Length: > 0 } origin
        && !string.Equals(origin, $"{request.Scheme}://{request.Host}", StringComparison.OrdinalIgnoreCase)
        && !(app.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [])
            .Contains(origin, StringComparer.OrdinalIgnoreCase))
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return;
    }
    var unsafeMethod = !HttpMethods.IsGet(request.Method) && !HttpMethods.IsHead(request.Method) && !HttpMethods.IsOptions(request.Method);
    var authWrite = request.Path.StartsWithSegments("/api/auth");
    var cookieUser = context.User.Identities.Any(identity => identity.IsAuthenticated && identity.AuthenticationType == AuthSession.Scheme);
    if (unsafeMethod && (authWrite || cookieUser))
    {
        try
        {
            if (HttpMethods.IsPost(request.Method) && request.Path.StartsWithSegments("/api/documents") &&
                string.IsNullOrWhiteSpace(request.Headers["X-CSRF-Token"]))
                throw new AntiforgeryValidationException("The upload requires the antiforgery header.");
            await context.RequestServices.GetRequiredService<IAntiforgery>().ValidateRequestAsync(context);
        }
        catch (AntiforgeryValidationException)
        {
            await Results.Json(new { error = "Request verification failed.", code = "ANTIFORGERY_FAILED" }, statusCode: 400).ExecuteAsync(context);
            return;
        }
    }
    if (await AuthSession.RenewIfDue(context)) await next(context);
});
app.UseMiddleware<NotificationApplicationGate>();
app.MapControllers();
app.MapHub<NotificationHub>("/api/notifications/hub", options => options.CloseOnAuthenticationExpiration = true).RequireRateLimiting("NotificationConnection");
app.MapGet("/api/capabilities",()=>Results.Ok(new{writable=true,export=true,versionedDetails=false}));
app.MapGet("/api/health", (HttpContext context) =>
{
    context.Response.Headers.CacheControl = "no-store";
    return Results.Ok(new { ok = true, role = applicationIdentity.Name });
}).AllowAnonymous();
app.MapGet("/api/ready", async (HttpContext context, IDatabaseReadinessProbe readiness, CancellationToken ct) =>
{
    context.Response.Headers.CacheControl = "no-store";
    try
    {
        await readiness.ProbeAsync(ct);
        return Results.Ok(new { ok = true, database = "connected" });
    }
    catch (OperationCanceledException) when (ct.IsCancellationRequested)
    {
        throw;
    }
    catch
    {
        return Results.Json(new { ok = false, database = "unavailable" }, statusCode: 503);
    }
}).AllowAnonymous();
// UseExceptionHandler is the API contract in every environment. Developer pages are
// deliberately not enabled: even development API consumers expect JSON, not HTML.
// Inspect local logs/debugger for details; production responses never contain stacks.
try
{
    await app.Services.GetRequiredService<IUtilLog>().InformationAsync("Application", "Startup", $"{applicationIdentity.Name} starting.");
    app.Run();
}
catch (Exception ex)
{
    try { await app.Services.GetRequiredService<IUtilLog>().CriticalAsync("Application", "Host", "Application host failed.", ex); }
    catch { Console.Error.WriteLine($"{applicationIdentity.Name} failed to start; check host configuration."); }
    throw;
}
