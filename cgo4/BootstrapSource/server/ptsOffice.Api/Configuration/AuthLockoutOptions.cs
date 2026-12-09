namespace ptsOffice.Api.Configuration;
public sealed class AuthLockoutOptions
{
    public int FailedAttempts { get; set; } = 5;
    public int Minutes { get; set; } = 15;
    public bool IsValid() => FailedAttempts is >= 2 and <= 20 && Minutes is >= 1 and <= 1440;
}
