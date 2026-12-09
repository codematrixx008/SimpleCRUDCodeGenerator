using CodeGenerator.Api.CodeGeneration.Metadata;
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
        return state switch { 0 => false, 3 => true, _ => throw new MetadataValidationException("MPM metadata migration is incomplete.") };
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
