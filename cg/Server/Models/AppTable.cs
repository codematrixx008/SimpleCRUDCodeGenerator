namespace CodeGenerator.Api.Models;

public sealed class AppTable
{
    public int TableId { get; set; }
    public string TableName { get; set; } = string.Empty;
    public int PrimaryKeyColumnId { get; set; }
    public string TableLabel { get; set; } = string.Empty;
    public string? SoftDeleteColumnName { get; set; }
    public bool IsStandardGridSource { get; set; }
}
