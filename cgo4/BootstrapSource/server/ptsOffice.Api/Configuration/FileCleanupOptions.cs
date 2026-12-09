namespace ptsOffice.Api.Configuration;
public sealed class FileCleanupOptions
{
    public bool Enabled { get; set; } = true;
    public bool DryRun { get; set; } = true;
    public int UnlinkedGraceHours { get; set; } = 24;
    public int IntervalMinutes { get; set; } = 60;
    public int BatchSize { get; set; } = 100;
    public int MaxAttempts { get; set; } = 5;
    public bool IsValid()=>UnlinkedGraceHours is >=1 and <=8760&&IntervalMinutes is >=1 and <=1440&&BatchSize is >=1 and <=1000&&MaxAttempts is >=1 and <=20;
}
