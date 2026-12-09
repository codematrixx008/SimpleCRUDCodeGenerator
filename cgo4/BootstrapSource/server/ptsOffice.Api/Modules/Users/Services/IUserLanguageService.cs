namespace ptsOffice.Api.Modules.Users;

public interface IUserLanguageService
{
    Task<UserLanguageSelection> GetAsync(int userId, CancellationToken ct);
    Task<UserLanguageUpdate> PutAsync(int userId, string? inputLanguage, CancellationToken ct);
}
