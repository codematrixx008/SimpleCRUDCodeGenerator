namespace CodeGenerator.Api.Models;

public sealed record MetadataChange<T>(T? Original, T Value) where T : class;
public sealed record RegisterTableRequest(AppTable Table, AppColumn PrimaryColumn);
