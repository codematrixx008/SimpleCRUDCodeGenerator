namespace ptsOffice.Api.Configuration;
public sealed class AuthSessionUiOptions
{
    public int WarningBeforeSeconds { get; set; } = 300;
    public int StatusRefreshSeconds { get; set; } = 60;
    public bool IsValid() => WarningBeforeSeconds is >=1 and <=3600 && StatusRefreshSeconds is >=1 and <=300;
}
