namespace ptsOffice.Api.Modules.Countries;

public sealed record CountryDto(int Id, string IsoCode, string Name, bool IsActive);
public sealed record CountryWrite(string IsoCode, string Name, bool IsActive);
