namespace ptsOffice.Api.Modules.Cities;

public sealed record CityDto(int Id, string Code, string Name, bool IsActive, int StateId);
public sealed record CityWrite(string Code, string Name, bool IsActive, int StateId);
