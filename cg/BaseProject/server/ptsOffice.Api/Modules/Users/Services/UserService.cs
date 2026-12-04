using System.Net.Mail;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Users;

public sealed class UserService(IUserRepository writes, IUtilLog? appLog = null)
{
    // Read Operations

    public async Task<UserDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(UserService), nameof(GetAsync));
        try { return MethodLogScope.Result<UserDto?>(scope, await writes.GetAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Existing write / specialized operations
    public Task<UserDto> CreateAsync(CreateUserRequest request, int actorUserId, CancellationToken ct)
    {
        var code = request.UserCode?.Trim();
        var name = request.DisplayName?.Trim();
        var email = NormalizeEmail(request.Email);
        if (code is not { Length: > 0 and <= 50 } || code.Any(char.IsControl))
            throw new ApiProblem(422, "Enter a valid login ID (1–50 characters).");
        if (name is not { Length: > 0 and <= 150 } || name.Any(char.IsControl))
            throw new ApiProblem(422, "Enter a valid display name (1–150 characters).");
        return writes.CreateAsync(new CreateUserRequest(code, name, email, request.IsActive), actorUserId, ct);
    }

    internal static string? NormalizeEmail(string? value)
    {
        var email = string.IsNullOrWhiteSpace(value) ? null : value.Trim();
        if (email is not null && (email.Length > 254 || !MailAddress.TryCreate(email, out var address) || address.Address != email))
            throw new ApiProblem(422, "Enter a valid email address.");
        return email;
    }
}
