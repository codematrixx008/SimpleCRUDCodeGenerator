using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Infrastructure.RelatedRecords;

public sealed record RelatedField(
    string Name, JsonValueKind Kind, int MaxLength = 0, bool AllowEmpty = false, string[]? Choices = null);

public sealed record RelatedRecordDefinition(
    string Table, string Key, RelatedField[] Fields, string[] OwnerFields)
{
    internal string TableName => $"dbo.[{Table}]";
    internal string[] ColumnNames => [Key, .. Fields.Select(field => field.Name)];
    internal string Projection(string? alias = null) =>
        string.Join(", ", ColumnNames.Select(name => alias is null ? $"[{name}]" : $"{alias}.[{name}]"));

    internal void RequireId(int id)
    {
        if (id <= 0)
            throw new ApiProblem(400, $"Invalid {Key}");
    }
}
