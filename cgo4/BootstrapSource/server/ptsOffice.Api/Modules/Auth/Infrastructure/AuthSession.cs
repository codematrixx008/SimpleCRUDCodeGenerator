using System.Globalization;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Auth;

internal static class AuthSession
{
    public const string Scheme = "EmployeeSession";
    public const string SessionClaim = "pts_session_id";

    private sealed record ValidatedSession(WebSession Session, DateTimeOffset? TicketExpiresUtc, bool ClaimsChanged = false);

    public static DateTimeOffset UtcNow() => AuthCredentialRules.UtcNow();

    public static AuthenticationProperties CookieProperties(DateTimeOffset issued, DateTimeOffset expires, bool rememberMe) => new()
    {
        IssuedUtc = issued,
        ExpiresUtc = expires,
        IsPersistent = rememberMe
    };

    public static ClaimsPrincipal Principal(int userId, string userCode, string displayName, Guid sessionId, IReadOnlyList<AccountRoleDto>? roles = null)
    {
        var claims = new List<Claim>
        {
            new("pts_user_id", userId.ToString(CultureInfo.InvariantCulture)),
            new(ClaimTypes.NameIdentifier, userId.ToString(CultureInfo.InvariantCulture)),
            new(ClaimTypes.Name, displayName),
            new("pts_user_code", userCode),
            new(SessionClaim, sessionId.ToString("D"))
        };
        foreach (var role in roles ?? [])
        {
            claims.Add(new Claim(AccountRoleClaims.RoleIdClaim, role.RoleId.ToString(CultureInfo.InvariantCulture)));
            claims.Add(new Claim(ClaimTypes.Role, role.RoleCode));
        }
        return new ClaimsPrincipal(new ClaimsIdentity(claims, Scheme));
    }

    public static async Task<ClaimsPrincipal> BuildPrincipal(HttpContext context, int userId, string userCode, string displayName, Guid sessionId, IReadOnlyList<AccountRoleDto> roles)
    {
        var principal = Principal(userId, userCode, displayName, sessionId, roles);
        foreach (var extension in context.RequestServices.GetServices<IAccountClaimContributor>())
        {
            var claims = await extension.GetClaimsAsync(userId, context.RequestAborted);
            // Only trusted, registered contributors may supply non-core claims.
            var identity = (ClaimsIdentity)principal.Identity!;
            identity.AddClaims(claims.Where(c => c.Type != identity.RoleClaimType && c.Type != identity.NameClaimType
                && c.Type != AccountRoleClaims.RoleIdClaim && c.Type != ClaimTypes.NameIdentifier
                && !principal.HasClaim(existing => existing.Type == c.Type)));
        }
        return principal;
    }

    public static Dictionary<string, object?> PublicAccount(HttpContext context, ClaimsPrincipal principal, int userId, string? userCode, string? displayName, IReadOnlyList<AccountRoleDto> roles)
    {
        var result = new Dictionary<string, object?>
        {
            ["userId"] = userId, ["userCode"] = userCode, ["displayName"] = displayName, ["roles"] = roles
        };
        foreach (var extension in context.RequestServices.GetServices<IAccountClaimContributor>())
            foreach (var field in extension.PublicFields(principal))
                result.TryAdd(field.Key, field.Value);
        return result;
    }

    public static bool TryRead(ClaimsPrincipal? principal, out int userId, out Guid sessionId)
    {
        userId = 0;
        sessionId = Guid.Empty;
        return principal?.Identity is { IsAuthenticated: true, AuthenticationType: Scheme }
            && int.TryParse(principal.FindFirstValue("pts_user_id"), out userId) && userId > 0
            && Guid.TryParse(principal.FindFirstValue(SessionClaim), out sessionId);
    }

    public static async Task CheckPrincipal(CookieValidatePrincipalContext context)
    {
        // These two explicitly anonymous probes must not validate a cookie against SQL.
        // Ignore the principal for the probe only; do not sign out or renew the session.
        if (HttpMethods.IsGet(context.Request.Method) &&
            context.HttpContext.GetEndpoint()?.Metadata.GetMetadata<IAllowAnonymous>() is not null &&
            (context.Request.Path.Equals(new PathString("/api/health")) ||
             context.Request.Path.Equals(new PathString("/api/ready"))))
        {
            context.RejectPrincipal();
            return;
        }
        if (TryRead(context.Principal, out var userId, out var sessionId))
        {
            var repository = context.HttpContext.RequestServices.GetRequiredService<IAuthSessionStore>();
            var observe = context.HttpContext.GetEndpoint()?.Metadata.GetMetadata<SessionObservationAttribute>() is not null;
            var session = await repository.FindSession(userId, sessionId, context.HttpContext.RequestAborted, recordActivity: !observe);
            if (session is not null)
            {
                var principal = await BuildPrincipal(context.HttpContext, session.UserId, session.UserCode, session.DisplayName, sessionId, session.Roles);
                var rolesChanged = !context.Principal!.GetRoleIds().SequenceEqual(principal.GetRoleIds()) ||
                    !context.Principal!.GetRoleCodes().SequenceEqual(principal.GetRoleCodes(), StringComparer.Ordinal);
                var claimsChanged = rolesChanged || !context.Principal!.Claims.Select(c => (c.Type, c.Value)).SequenceEqual(principal.Claims.Select(c => (c.Type, c.Value)));
                context.ReplacePrincipal(principal);
                context.HttpContext.Features.Set(new ValidatedSession(session, context.Properties.ExpiresUtc, claimsChanged));
                return;
            }
        }
        context.RejectPrincipal();
        await context.HttpContext.SignOutAsync(Scheme);
    }

    public static async Task<bool> RenewIfDue(HttpContext context)
    {
        var validated = context.Features.Get<ValidatedSession>();
        var endpoint = context.GetEndpoint();
        if (validated is null || endpoint is null || endpoint.Metadata.GetMetadata<SessionObservationAttribute>() is not null || endpoint.Metadata.GetMetadata<IAllowAnonymous>() is not null ||
            HttpMethods.IsOptions(context.Request.Method) ||
            !TryRead(context.User, out var userId, out var sessionId) ||
            validated.Session.UserId != userId || validated.Session.SessionId != sessionId)
            return true;

        var session = validated.Session;
        var now = UtcNow();
        var options = context.RequestServices.GetRequiredService<IOptions<AuthSessionOptions>>().Value;
        var window = options.Window(session.RememberMe);
        var renewalThreshold = now.AddTicks(window.Ticks / 2).UtcDateTime;
        if (session.ExpiresUtc <= renewalThreshold && session.ExpiresUtc < session.AbsoluteExpiresUtc)
        {
            var repository = context.RequestServices.GetRequiredService<IAuthSessionStore>();
            var updated = await repository.TryRenewSession(session, renewalThreshold, now.Add(window).UtcDateTime,
                context.RequestAborted);
            if (updated is DateTime expiry)
            {
                session = session with
                {
                    ExpiresUtc = expiry
                };
            }
            else
            {
                // A concurrent renewal, sign-out, or deactivation can win the same session row.
                var latest = await repository.FindSession(userId, sessionId, context.RequestAborted);
                if (latest is null)
                {
                    await context.SignOutAsync(Scheme);
                    await context.ChallengeAsync(Scheme);
                    return false;
                }
                session = latest;
            }
        }

        var effectiveExpiry = new DateTimeOffset(DateTime.SpecifyKind(session.ExpiresUtc, DateTimeKind.Utc));
        if (validated.TicketExpiresUtc is null || validated.TicketExpiresUtc < effectiveExpiry || validated.ClaimsChanged)
            await context.SignInAsync(Scheme, await BuildPrincipal(context, session.UserId, session.UserCode, session.DisplayName, sessionId, session.Roles),
                CookieProperties(now, effectiveExpiry, session.RememberMe));
        context.Features.Set(new ValidatedSession(session, effectiveExpiry));
        var status = Status(context);
        context.Response.Headers["X-PTS-Session-Expires"] = status.ExpiresUtc.ToString("O", CultureInfo.InvariantCulture);
        context.Response.Headers["X-PTS-Session-Absolute"] = status.AbsoluteExpiresUtc.ToString("O", CultureInfo.InvariantCulture);
        context.Response.Headers["X-PTS-Session-Server"] = status.ServerUtc.ToString("O", CultureInfo.InvariantCulture);
        return true;
    }

    internal static IReadOnlyList<AccountRoleDto> Roles(HttpContext context) =>
        context.Features.Get<ValidatedSession>()?.Session.Roles ?? [];

    internal static SessionStatusDto Status(HttpContext context)
    {
        var validated = context.Features.Get<ValidatedSession>() ?? throw new ApiProblem(401, "The session is unavailable.");
        var session = validated.Session;
        var now = UtcNow();
        var options = context.RequestServices.GetRequiredService<IOptions<AuthSessionOptions>>().Value;
        var ui = context.RequestServices.GetRequiredService<IOptions<AuthSessionUiOptions>>().Value;
        var sql = new DateTimeOffset(DateTime.SpecifyKind(session.ExpiresUtc, DateTimeKind.Utc));
        var absolute = new DateTimeOffset(DateTime.SpecifyKind(session.AbsoluteExpiresUtc, DateTimeKind.Utc));
        var effective = validated.TicketExpiresUtc is { } ticket && ticket < sql ? ticket : sql;
        var window = options.Window(session.RememberMe);
        var candidate = now.Add(window);
        if (candidate > absolute)
            candidate = absolute;
        var due = sql <= now.AddTicks(window.Ticks / 2);
        var warning = Math.Max(1, Math.Min(ui.WarningBeforeSeconds, (int)Math.Min(int.MaxValue, window.TotalSeconds / 2)));
        var refresh = Math.Max(1, Math.Min(ui.StatusRefreshSeconds, Math.Max(1, warning / 2)));
        return new(now, effective, absolute, warning, refresh, effective > now && (due && candidate > sql || effective < sql));
    }

    public static bool ValidPassword(string? password) => AuthCredentialRules.ValidPassword(password);

    public static async Task RunMaintenance(WebApplication app, string[] args)
    {
        using var scope = app.Services.CreateScope();
        var maintenance = scope.ServiceProvider.GetRequiredService<IAccountMaintenanceService>();
        switch (args[0])
        {
            case "--seed-demo-users":
                if (!app.Environment.IsDevelopment())
                    throw new InvalidOperationException("Demo login setup requires Development.");
                var demoPassword = app.Configuration["Auth:DemoSeedPassword"];
                if (!ValidPassword(demoPassword))
                    throw new InvalidOperationException("Set Auth__DemoSeedPassword to 12–128 characters.");
                var activated = await maintenance.SeedDemoAsync(demoPassword!, default);
                Console.WriteLine(activated.Length == 0 ? "Demo accounts already activated or no matching demo users found."
                    : $"Activated demo logins: {string.Join(", ", activated.Order())}");
                break;
            case "--bootstrap-user":
                var code = app.Configuration["Auth:BootstrapUserCode"]?.Trim() ?? "ADMIN";
                var password = app.Configuration["Auth:BootstrapPassword"];
                if (code is not { Length: > 0 and <= 50 } || !ValidPassword(password))
                    throw new InvalidOperationException("Set Auth__BootstrapPassword (12–128 characters); Auth__BootstrapUserCode defaults to ADMIN.");
                if (!await maintenance.BootstrapAsync(code, password!, default))
                    throw new InvalidOperationException("An activated account or the supplied UserCode already exists.");
                Console.WriteLine("Initial administrator created and ADMIN role assigned.");
                break;
            case "--resend-activation":
                if (args.Length != 2)
                    throw new InvalidOperationException("Specify a valid UserCode after --resend-activation.");
                var outcome = await maintenance.ResendActivationAsync(args[1], default);
                if (outcome == ActivationResendOutcome.AccountNotFound)
                    throw new InvalidOperationException("Specify a valid UserCode after --resend-activation.");
                if (outcome != ActivationResendOutcome.Sent)
                    throw new InvalidOperationException("No activation delivered. Check the account and email configuration.");
                Console.WriteLine("Activation email sent.");
                break;
        }
    }
}
