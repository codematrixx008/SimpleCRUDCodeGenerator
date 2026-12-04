namespace ptsOffice.Api.Modules.States;

public sealed record StateDto(int Id, string Code, string Name, bool IsActive, int CountryId);
public sealed record StateWrite(string Code, string Name, bool IsActive, int CountryId);
