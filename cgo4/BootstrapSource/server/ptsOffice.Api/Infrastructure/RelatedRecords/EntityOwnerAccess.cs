using System.Data.Common;
using System.Security.Claims;
using System.Text.Json;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.UserContext;
using ptsOffice.Api.Modules.Auth;
using ptsOffice.Api.Modules.Grids;

namespace ptsOffice.Api.Infrastructure.RelatedRecords;

public sealed record EntityOwner(int EntityTypeId, string EntityId, int UserId, bool CanWrite);
public sealed record EntityOwnerChoice(string Value, string Label);

public sealed class EntityOwnerAccess(DbExecutor commands, IConfiguration configuration, IEnumerable<IEntityOwnerAccessPolicy> policies, IUtilLog? appLog = null)
{
    private sealed record OwnerRegistration(string EntityTypeCode, bool AddressDirectory);

    internal static bool ValidKey(string? key) => key is { Length: > 0 and <= 64 }
        && key == key.Trim() && !key.Any(char.IsControl);

    internal static int RequireDirectory(ClaimsPrincipal user)
    {
        if (!AuthSession.TryRead(user, out _, out _))
            throw new ApiProblem(403, "Authenticated owner access is required.");
        return LocalizedAccount.UserId(user);
    }

    // Legacy policy for other owner-scoped operations (including profile-file versions).
    public Task<EntityOwner> Require(ClaimsPrincipal user, int entityTypeId, string? entityId, bool write, CancellationToken ct) =>
        RequireCore(user, entityTypeId, entityId, write, documentsNotes: false, ct: ct);

    public Task<EntityOwner> RequireDocumentsNotes(ClaimsPrincipal user, int entityTypeId, string? entityId, bool write, CancellationToken ct) =>
        RequireCore(user, entityTypeId, entityId, write, documentsNotes: true, ct: ct);

    private async Task<EntityOwner> RequireCore(ClaimsPrincipal user, int entityTypeId, string? entityId, bool write, bool documentsNotes, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(EntityOwnerAccess), nameof(Require));
        try
        {
            var userId = RequireDirectory(user);
            var registration = await ResolveType(entityTypeId, entityId, ct);
            var policy = Policy(registration.EntityTypeCode);
            if (policy is not null && !policy.IsCanonicalKey(entityId!))
                throw new ApiProblem(400, "A valid entity owner is required.");
            var (canRead, canWrite) = policy is null
                ? ConfiguredAccess(user, registration.EntityTypeCode, entityId!)
                : documentsNotes ? policy.AccessDocumentsNotes(user, entityId!) : policy.Access(user, entityId!);
            if (!canRead || (write && !canWrite))
                throw new ApiProblem(403, "Access to this owner's Documents and Notes is unavailable.");
            await RequireExists(entityTypeId, entityId!, ct);
            return MethodLogScope.Result<EntityOwner>(scope, new EntityOwner(entityTypeId, entityId!, userId, canWrite));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Addresses retain the existing authenticated directory policy. A new owner type
    // is excluded until its application-owned registration explicitly opts in.
    public async Task<EntityOwner> RequireAddress(ClaimsPrincipal user, int entityTypeId, string? entityId, CancellationToken ct)
    {
        var userId = RequireDirectory(user);
        var registration = await ResolveType(entityTypeId, entityId, ct);
        if (Policy(registration.EntityTypeCode) is { } policy && !policy.IsCanonicalKey(entityId!))
            throw new ApiProblem(400, "A valid entity owner is required.");
        if (!registration.AddressDirectory)
            throw new ApiProblem(403, "Address directory access is unavailable for this owner type.");
        await RequireExists(entityTypeId, entityId!, ct);
        return new EntityOwner(entityTypeId, entityId!, userId, true);
    }

    public async Task<IReadOnlyList<EntityOwnerChoice>> Options(ClaimsPrincipal user, int entityTypeId, CancellationToken ct)
    {
        RequireDirectory(user);
        if (!await commands.ExecuteScalarAsync<bool>("""
            SELECT CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.RelatedEntityOwners WHERE EntityTypeId=@EntityTypeId AND AddressDirectory=1) THEN 1 ELSE 0 END AS bit);
            """, new { entityTypeId }, ct: ct))
            throw new ApiProblem(422, "No active Address owner resolver for this entity type.");
        return (await commands.QueryAsync<EntityOwnerChoice>("""
            SELECT EntityId AS Value, DisplayName AS Label FROM dbo.RelatedEntityOwners
            WHERE EntityTypeId=@EntityTypeId AND AddressDirectory=1 AND EntityId IS NOT NULL
            ORDER BY DisplayName, EntityId;
            """, new { entityTypeId }, ct: ct)).ToArray();
    }

    // Compatibility for existing Employee Address clients; Phone keeps its own header unchanged.
    public async Task<int> EmployeeTypeId(CancellationToken ct)
    {
        var id = await commands.ExecuteScalarAsync<int>("""
            SELECT COALESCE(MAX(entityTypeId),0) FROM dbo.EntityTypes WHERE entityTypeCode=N'EMP' AND isActive=1;
            """, ct: ct);
        if (id <= 0) throw new ApiProblem(404, "Employee owner type was not found.");
        return id;
    }

    private IEntityOwnerAccessPolicy? Policy(string typeCode) => policies.SingleOrDefault(policy => string.Equals(policy.EntityTypeCode, typeCode, StringComparison.OrdinalIgnoreCase));

    private (bool CanRead, bool CanWrite) ConfiguredAccess(ClaimsPrincipal user, string typeCode, string entityId)
    {
        var userCode = user.FindFirstValue("pts_user_code") ?? string.Empty;
        var grant = configuration.GetSection("RelatedOwners:Grants").GetSection(typeCode).GetChildren()
            .FirstOrDefault(section => string.Equals(section.Key, userCode, StringComparison.OrdinalIgnoreCase))
            ?.GetChildren().FirstOrDefault(section => string.Equals(section.Key, entityId, StringComparison.Ordinal));
        return (grant?.GetValue<bool?>("Read") ?? false, grant?.GetValue<bool?>("Write") ?? false);
    }

    private async Task<OwnerRegistration> ResolveType(int entityTypeId, string? entityId, CancellationToken ct)
    {
        if (entityTypeId <= 0 || !ValidKey(entityId))
            throw new ApiProblem(400, "A valid entity owner is required.");
        return await commands.QuerySingleOrDefaultAsync<OwnerRegistration>("""
            SELECT DISTINCT EntityTypeCode, AddressDirectory FROM dbo.RelatedEntityOwners
            WHERE EntityTypeId=@EntityTypeId;
            """, new { entityTypeId }, ct: ct) ?? throw new ApiProblem(404, "Entity owner type was not found.");
    }

    private async Task RequireExists(int entityTypeId, string entityId, CancellationToken ct)
    {
        if (!await commands.ExecuteScalarAsync<bool>("""
            SELECT CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.RelatedEntityOwners
                WHERE EntityTypeId=@EntityTypeId AND EntityId=@EntityId AND DATALENGTH(EntityId)=DATALENGTH(@EntityId))
                THEN 1 ELSE 0 END AS bit);
            """, new { entityTypeId, entityId }, ct: ct))
            throw new ApiProblem(404, "Entity owner was not found.");
    }

    internal static async Task VerifyOwner(DbConnection db, DbTransaction tx, EntityOwner owner, CancellationToken ct)
    {
        if (!ValidKey(owner.EntityId) || !await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<bool>("""
            SELECT CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.RelatedEntityOwners WITH (HOLDLOCK)
                WHERE EntityTypeId=@EntityTypeId AND EntityId=@EntityId AND DATALENGTH(EntityId)=DATALENGTH(@EntityId))
                THEN 1 ELSE 0 END AS bit);
            """, new { owner.EntityId, owner.EntityTypeId }))
            throw new ApiProblem(404, "Entity owner was not found.");
    }

    internal async Task RequireGrid(ClaimsPrincipal user, JsonElement input, CancellationToken ct)
    {
        var gridId = GridQueryInput.RequiredId(input, "GridId");
        if (gridId == 1004) { RequireDirectory(user); return; }
        if (gridId is not (1006 or 1019 or 1020 or 1030 or 1031 or 1032)) return;
        var contexts = input.EnumerateObject().Where(p => p.Name.Equals("ContextIds", StringComparison.OrdinalIgnoreCase)).ToArray();
        if (contexts.Length != 1 || contexts[0].Name != "ContextIds" || contexts[0].Value.ValueKind != JsonValueKind.Object)
            throw new ApiProblem(400, "The request must have one owner context.");
        var owner = contexts[0].Value;
        if (owner.EnumerateObject().Count() != 2 || !owner.TryGetProperty("entityTypeId", out var type) || type.ValueKind != JsonValueKind.Number || !type.TryGetInt32(out var typeId) || !owner.TryGetProperty("entityId", out var id) || id.ValueKind != JsonValueKind.String)
            throw new ApiProblem(400, "Invalid owner context.");
        if (gridId == 1006) { await RequireAddress(user, typeId, id.GetString(), ct); return; }
        if (gridId == 1032)
        {
            if (typeId != await EmployeeTypeId(ct))
                throw new ApiProblem(400, "Employee profile versions require an Employee owner.");
            await Require(user, typeId, id.GetString(), false, ct);
            return;
        }
        await RequireDocumentsNotes(user, typeId, id.GetString(), false, ct);
    }
}
