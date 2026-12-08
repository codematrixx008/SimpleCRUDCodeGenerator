namespace CodeGenerator.Api.Models.Generation;

/// <summary>Read-only physical facts, separate from AppColumns UI semantics.</summary>
public sealed class PhysicalColumnMetadata
{
    public string Name { get; set; } = string.Empty;
    public string SqlType { get; set; } = string.Empty;
    public short MaxLength { get; set; }
    public byte Precision { get; set; }
    public byte Scale { get; set; }
    public bool Nullable { get; set; }
    public bool Identity { get; set; }
    public bool Computed { get; set; }
    public bool PrimaryKey { get; set; }
    public int GeneratedAlwaysType { get; set; }
    public string? DefaultDefinition { get; set; }
    public bool SingleColumnUnique { get; set; }
    public string? CollationName { get; set; }
    public string? IdentitySeed { get; set; }
    public string? IdentityIncrement { get; set; }
    public bool RowVersion => SqlType is "timestamp" or "rowversion";
}

/// <summary>Read-only constraint information for review-only fresh DDL. Never used as migration approval.</summary>
public sealed record PhysicalKeyMetadata(string Name, string ColumnName, bool PrimaryKey, bool Clustered);
public sealed record PhysicalTableDdlMetadata(bool SimpleTable, PhysicalKeyMetadata[] Keys);

public sealed record ModuleMetadataSnapshot(FormSchemaSnapshot Layout, AppTable Table, PhysicalColumnMetadata[] PhysicalColumns,
    bool PhysicalSourceEligible, PhysicalTableDdlMetadata? Ddl = null, int[]? ExistingChoiceGroupIds = null);
