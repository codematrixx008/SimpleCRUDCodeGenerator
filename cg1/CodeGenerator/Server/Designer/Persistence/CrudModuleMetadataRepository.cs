using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Models.Designer;
using Dapper;
using Microsoft.Data.SqlClient;

namespace CodeGenerator.Api.Repositories;

// Optional additive schema during staged development. Inspect only the App metadata capability;
// never infer module definitions from physical business schema.
internal static class CrudModuleMetadataRepository
{
    internal static async Task<bool> IsInstalledAsync(SqlConnection connection, SqlTransaction? transaction, CancellationToken ct)
    {
        var state = await connection.ExecuteScalarAsync<int>(new CommandDefinition("""
            SELECT (CASE WHEN OBJECT_ID(N'dbo.AppCrudModules', N'U') IS NULL THEN 0 ELSE 1 END) +
                   (CASE WHEN COL_LENGTH(N'dbo.AppPages', N'CrudModuleID') IS NULL THEN 0 ELSE 2 END);
            """, transaction: transaction, cancellationToken: ct));
        if (state == 0) return false;
        if (state != 3) throw new MetadataValidationException("MPM metadata migration is incomplete.");
        var missing = (await connection.QueryAsync<string>(new CommandDefinition(MpmSchemaPreflight.Sql,
            transaction: transaction, cancellationToken: ct))).ToArray();
        if (missing.Length != 0)
            throw new MetadataValidationException("MPM metadata schema does not match the reviewed contract: " + string.Join(", ", missing));
        return true;
    }
    internal static async Task<Dictionary<int,int>> ReadBindingsAsync(SqlConnection connection, SqlTransaction? transaction, int[] pageIds, CancellationToken ct)
    {
        if (pageIds.Length == 0 || !await IsInstalledAsync(connection, transaction, ct)) return [];
        var rows = await connection.QueryAsync<(int PageID,int CrudModuleID)>(new CommandDefinition(
            "SELECT PageID, CrudModuleID FROM dbo.AppPages WHERE PageID IN @Ids AND CrudModuleID IS NOT NULL;",
            new { Ids = pageIds }, transaction, cancellationToken: ct));
        return rows.ToDictionary(r => r.PageID, r => r.CrudModuleID);
    }
    internal static async Task<ModuleIdentity[]> ListAsync(SqlConnection connection, SqlTransaction? transaction, CancellationToken ct)
    {
        if (!await IsInstalledAsync(connection, transaction, ct)) return [];
        return (await connection.QueryAsync<ModuleIdentity>(new CommandDefinition("""
            SELECT CrudModuleID, TableID, ModuleKey, GeneratedSymbol, IsDefault, IsActive, ContractSettingsJson, Revision
            FROM dbo.AppCrudModules ORDER BY CrudModuleID;
            """, transaction: transaction, cancellationToken: ct))).ToArray();
    }
    internal static async Task<ModuleIdentity> CreateAsync(SqlConnection connection, SqlTransaction tx,
        CreateCrudModuleRequest request, CancellationToken ct)
    {
        if (!await IsInstalledAsync(connection, tx, ct))
            throw new MetadataValidationException("Install the reviewed MPM registry on the test database before creating modules.");
        if (request.TableID <= 0 || !ModuleContract.ValidIdentifier(request.ModuleKey) ||
            !ModuleContract.ValidIdentifier(request.GeneratedSymbol) || request.Policy is null ||
            !char.IsLower(request.ModuleKey[0]) || !char.IsUpper(request.GeneratedSymbol[0]))
            throw new MetadataValidationException("A registered table, lower-camel ModuleKey, PascalCase symbol and explicitly reviewed write policy are required.");
        var existing = await ListAsync(connection, tx, ct);
        if (existing.Any(m => string.Equals(m.ModuleKey, request.ModuleKey, StringComparison.OrdinalIgnoreCase) ||
                              string.Equals(m.GeneratedSymbol, request.GeneratedSymbol, StringComparison.OrdinalIgnoreCase)))
            throw new MetadataValidationException("MPM module key or generated symbol is already registered.");
        var hasDefault = existing.Any(m => m.TableID == request.TableID && m.IsActive && m.IsDefault);
        if (request.IsDefault == hasDefault)
            throw new MetadataValidationException(hasDefault
                ? "A default module already exists. Creating a separate module requires explicit variant selection."
                : "The first active module for a table must be its default module.");
        var table = await connection.QuerySingleOrDefaultAsync<AppTable>(new CommandDefinition(
            "SELECT TableId, TableName, PrimaryKeyColumnId, TableLabel, SoftDeleteColumnName, IsStandardGridSource FROM dbo.AppTables WHERE TableId=@TableId;",
            new { TableId = request.TableID }, tx, cancellationToken: ct))
            ?? throw new MetadataValidationException("The selected table is not registered.");
        var columns = (await connection.QueryAsync<AppColumn>(new CommandDefinition(AppColumnsRepository.SelectSql + " WHERE c.TableId=@TableId ORDER BY c.ColumnId;",
            new { TableId = request.TableID }, tx, cancellationToken: ct))).ToArray();
        // ID allocation is serialized by the same application lock as Final Save; no new identity column.
        var id = await connection.ExecuteScalarAsync<long>(new CommandDefinition(
            "SELECT COALESCE(MAX(CONVERT(bigint, CrudModuleID)), 0) + 1 FROM dbo.AppCrudModules WITH (UPDLOCK, HOLDLOCK);",
            transaction: tx, cancellationToken: ct));
        if (id <= 0 || id > int.MaxValue) throw new MetadataValidationException("MPM module ID capacity reached.");
        var candidate = new ModuleIdentity((int)id, request.TableID, request.ModuleKey, request.GeneratedSymbol,
            request.IsDefault, true, System.Text.Json.JsonSerializer.Serialize(request.Policy), new byte[8]);
        ModuleContract contract;
        try { contract = ModuleContract.Build(candidate, table, columns); }
        catch (Exception ex) when (ex is InvalidOperationException or System.Text.Json.JsonException) { throw new MetadataValidationException(ex.Message); }
        var policyJson = System.Text.Json.JsonSerializer.Serialize(contract.Policy);
        return await connection.QuerySingleAsync<ModuleIdentity>(new CommandDefinition("""
            INSERT dbo.AppCrudModules (CrudModuleID, TableID, ModuleKey, GeneratedSymbol, IsDefault, IsActive, ContractSettingsJson)
            OUTPUT inserted.CrudModuleID, inserted.TableID, inserted.ModuleKey, inserted.GeneratedSymbol,
                   inserted.IsDefault, inserted.IsActive, inserted.ContractSettingsJson, inserted.Revision
            VALUES (@CrudModuleID, @TableID, @ModuleKey, @GeneratedSymbol, @IsDefault, 1, @PolicyJson);
            """, new { candidate.CrudModuleID, candidate.TableID, candidate.ModuleKey, candidate.GeneratedSymbol, candidate.IsDefault, PolicyJson = policyJson },
            tx, cancellationToken: ct));
    }

    // Called under the existing metadata lock and serializable Final Save transaction.
    // Legacy rows are not silently migrated. Reassignment/retirement needs the later ownership workflow.
    internal static async Task<DesignerDocument> ResolveAsync(SqlConnection connection, SqlTransaction tx, DesignerDocument document,
        IReadOnlyList<DesignerDocument> previous, CancellationToken ct)
    {
        if (!await IsInstalledAsync(connection, tx, ct))
        {
            if (document.AppPages.Any(p => p.CrudModuleID.HasValue)) throw new MetadataValidationException("MPM registry is not installed.");
            return document;
        }
        var modules = await ListAsync(connection, tx, ct);
        var old = previous.SelectMany(d => d.AppPages).ToDictionary(p => p.PageID);
        var result = new List<DesignerPage>();
        foreach (var page in document.AppPages)
        {
            old.TryGetValue(page.PageID, out var prior);
            var root = document.AppLayoutMappings.Single(l => l.PageID == page.PageID && l.ParentLayoutID is null);
            var purpose = document.AppLayoutProperties.SingleOrDefault(p => p.LayoutID == root.LayoutID)?.Settings;
            var main = root.LayoutType == "Page" && (purpose is null || !purpose.Value.TryGetProperty("DesignPurpose", out var p) || p.ValueKind == System.Text.Json.JsonValueKind.Null || p.GetString() is "Main" or "");
            int? id = page.CrudModuleID ?? prior?.CrudModuleID;
            if (prior?.CrudModuleID is int oldId && id != oldId)
                throw new MetadataValidationException("MPM module reassignment requires reviewed publication ownership; not enabled in this checkpoint.");
            if (!main || page.PrimaryTableID is null)
            {
                if (id.HasValue) throw new MetadataValidationException("Only Main pages with an assigned table may bind a CRUD module.");
                result.Add(page); continue;
            }
            // Auto-reuse on NEW pages only; never silently migrate existing unmapped pages.
            if (id is null && prior is null) id = modules.SingleOrDefault(m => m.IsActive && m.IsDefault && m.TableID == page.PrimaryTableID)?.CrudModuleID;
            if (id is int moduleId)
            {
                var module = modules.SingleOrDefault(m => m.CrudModuleID == moduleId && m.IsActive && m.TableID == page.PrimaryTableID)
                    ?? throw new MetadataValidationException("MPM: selected module is inactive, missing or assigned to another table.");
                var table = await connection.QuerySingleAsync<AppTable>(new CommandDefinition(
                    "SELECT TableId, TableName, PrimaryKeyColumnId, TableLabel, SoftDeleteColumnName, IsStandardGridSource FROM dbo.AppTables WHERE TableId=@TableId;",
                    new { TableId = module.TableID }, tx, cancellationToken: ct));
                var columns = (await connection.QueryAsync<AppColumn>(new CommandDefinition(AppColumnsRepository.SelectSql + " WHERE c.TableId=@TableId ORDER BY c.ColumnId;",
                    new { TableId = module.TableID }, tx, cancellationToken: ct))).ToArray();
                try { _ = ModuleContract.Build(module, table, columns); }
                catch (Exception ex) when (ex is InvalidOperationException or System.Text.Json.JsonException) { throw new MetadataValidationException(ex.Message); }
            }
            result.Add(page with { CrudModuleID = id });
        }
        return document with { AppPages = result.ToArray() };
    }
}
