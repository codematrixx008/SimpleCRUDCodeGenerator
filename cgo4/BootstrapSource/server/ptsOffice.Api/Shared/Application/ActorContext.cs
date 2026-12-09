namespace ptsOffice.Api.Shared.Application;

/// <summary>
/// Trusted account identifiers supplied by an authenticated boundary adapter.
/// Never populate these fields from an untrusted request body.
/// </summary>
public readonly record struct ActorContext(int UserId, int? EmployeeId = null);
