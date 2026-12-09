namespace ptsOffice.Api.Modules.PhoneNumbers;

public sealed record PhoneDto(int PhoneId, int EmployeeId, string PhoneType, bool Dial, string FullPhone, string Remarks);
