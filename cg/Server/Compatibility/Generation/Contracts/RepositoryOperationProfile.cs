using CodeGenerator.Api.Generation.Models;

namespace CodeGenerator.Api.Generation.Contracts;

/// <summary>Closed typed repository vocabulary. JSON selects reviewed operations, never C# source text.</summary>
public sealed record RepositoryOperationProfile(string[] Queries, string[] Writes)
{
    private static readonly string[] QueryOrder = ["Get", "Options"];
    private static readonly string[] WriteOrder = ["Lock", "GetForUpdate", "Create", "Patch", "Delete"];
    public static RepositoryOperationProfile StandardCrud => new(["Get"], [.. WriteOrder]);
    public static RepositoryOperationProfile Full => new([.. QueryOrder], [.. WriteOrder]);

    public void ValidateFull()
    {
        if (Queries is null || Writes is null || !Queries.SequenceEqual(QueryOrder, StringComparer.Ordinal) ||
            !Writes.SequenceEqual(WriteOrder, StringComparer.Ordinal))
            throw new GenerationException("REPOSITORY_OPERATIONS_NOT_REVIEWED",
                "The current complete module pack requires the exact reviewed query/write profile. Partial or specialized profiles require a separate reviewed implementation.");
    }

    public void ValidateStandardCrud()
    {
        if (Queries is null || Writes is null || !Queries.SequenceEqual(new[] { "Get" }, StringComparer.Ordinal) ||
            !Writes.SequenceEqual(WriteOrder, StringComparer.Ordinal))
            throw new GenerationException("REPOSITORY_OPERATIONS_NOT_REVIEWED", "This standard CRUD contract requires its supported Get and transactional write operations. Specialized static repositories remain protected.");
    }

    public string QueryDeclarations(string name) => Declarations(name, Queries);
    public string WriteDeclarations(string name) => Declarations(name, Writes);

    private string Declarations(string name, IEnumerable<string> operations)
    {
        if (Queries?.SequenceEqual(new[] { "Get" }, StringComparer.Ordinal) == true) ValidateStandardCrud();
        else ValidateFull();
        return string.Join("\n", operations.Select(operation => "    " + (operation switch
        {
            "Get" => $"Task<{name}Dto?> GetAsync(int id, CancellationToken ct);",
            "Options" => $"Task<{name}OptionsResult> OptionsAsync({name}OptionsRequest request, CancellationToken ct);",
            "Lock" => "Task LockAsync(IWriteSession session, CancellationToken ct);",
            "GetForUpdate" => $"Task<{name}Dto?> GetForUpdateAsync(int id, IWriteSession session, CancellationToken ct);",
            "Create" => $"Task<{name}Dto> CreateAsync({name}Write values, IWriteSession session, CancellationToken ct);",
            "Patch" => $"Task<{name}Dto> PatchAsync(int id, {name}Write values, IWriteSession session, CancellationToken ct);",
            "Delete" => "Task<bool> DeleteAsync(int id, CancellationToken ct);",
            _ => throw new GenerationException("REPOSITORY_OPERATIONS_NOT_REVIEWED", "Unknown repository operation.")
        })));
    }
}
