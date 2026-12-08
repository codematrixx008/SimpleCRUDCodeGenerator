namespace ptsOffice.Api.Modules.Addresses;

public sealed record AddressDto(int AddressId, int EntityTypeId, string EntityId, string AddressType, string CompleteAddress, bool Map);
