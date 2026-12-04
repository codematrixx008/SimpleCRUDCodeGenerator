namespace ptsOffice.Api.Infrastructure.Database;

/// <summary>Host readiness check. Unlike liveness, readiness requires a working SQL connection.</summary>
public interface IDatabaseReadinessProbe
{
    Task ProbeAsync(CancellationToken ct);
}
