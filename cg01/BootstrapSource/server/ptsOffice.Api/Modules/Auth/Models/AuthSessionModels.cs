namespace ptsOffice.Api.Modules.Auth;
public sealed record SessionStatusDto(DateTimeOffset ServerUtc, DateTimeOffset ExpiresUtc,
    DateTimeOffset AbsoluteExpiresUtc, int WarningBeforeSeconds, int RefreshAfterSeconds, bool CanExtend);
