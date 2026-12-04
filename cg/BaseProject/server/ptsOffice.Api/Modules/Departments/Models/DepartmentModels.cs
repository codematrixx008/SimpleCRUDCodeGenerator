namespace ptsOffice.Api.Modules.Departments;

public sealed record DepartmentDto(int Id, string Code, string Name, bool IsActive, string? CityName, DateTime CreatedUtc, byte[] RowVersion, string? Category = null);
public sealed record DepartmentWrite(string Code, string Name, bool IsActive, string? CityName, string? Category);
