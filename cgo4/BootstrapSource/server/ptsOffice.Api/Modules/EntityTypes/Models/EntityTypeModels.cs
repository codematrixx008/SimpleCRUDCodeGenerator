namespace ptsOffice.Api.Modules.EntityTypes;

public sealed record EntityTypeDto(int EntityTypeId, string EntityTypeCode, string EntityTypeName,
    bool IsActive, DateTimeOffset CreatedAtUtc, DateTimeOffset? UpdatedAtUtc);
