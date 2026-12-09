namespace ptsOffice.Api.Configuration;
public sealed class FileLifecycleOptions
{
    public int RestoreDays { get; set; } = 30;
    public bool IsValid() => RestoreDays is >= 1 and <= 365;
}
