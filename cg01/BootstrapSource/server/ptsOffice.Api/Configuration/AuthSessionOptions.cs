namespace ptsOffice.Api.Configuration;

public sealed class AuthSessionOptions
{
    public const string Section = "Auth:Session";

    public TimeSpan StandardWindow { get; set; } = TimeSpan.FromHours(8);
    public TimeSpan StandardAbsoluteLimit { get; set; } = TimeSpan.FromHours(24);
    public TimeSpan RememberedWindow { get; set; } = TimeSpan.FromDays(7);
    public TimeSpan RememberedAbsoluteLimit { get; set; } = TimeSpan.FromDays(30);

    public TimeSpan Window(bool rememberMe) => rememberMe ? RememberedWindow : StandardWindow;

    public TimeSpan AbsoluteLimit(bool rememberMe) => rememberMe ? RememberedAbsoluteLimit : StandardAbsoluteLimit;

    public bool IsValid() => ValidPair(StandardWindow, StandardAbsoluteLimit)
        && ValidPair(RememberedWindow, RememberedAbsoluteLimit);

    private static bool ValidPair(TimeSpan window, TimeSpan limit) => window > TimeSpan.Zero
        && limit >= window && window.Ticks % TimeSpan.TicksPerSecond == 0
        && limit.Ticks % TimeSpan.TicksPerSecond == 0;
}
