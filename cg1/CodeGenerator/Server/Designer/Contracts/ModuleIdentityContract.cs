using CodeGenerator.Api.Models.Generation;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Services;
using CodeGenerator.Api.Repositories;
using Microsoft.CodeAnalysis.CSharp;

namespace CodeGenerator.Api.Designer.Metadata;

// Independent durable identity. Do not derive a module key from a PageKey.
public sealed record ModuleIdentity(int CrudModuleID, int TableID, string ModuleKey, string GeneratedSymbol,
    bool IsDefault, bool IsActive, string ContractSettingsJson, byte[] Revision);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record ModuleWritePolicy(int Version, int[] CreateColumnIds, int[] UpdateColumnIds, int[] RequiredInsertColumnIds);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record CreateCrudModuleRequest(int TableID, string ModuleKey, string GeneratedSymbol, bool IsDefault, ModuleWritePolicy Policy);

public sealed record ModuleContract(ModuleIdentity Identity, string PhysicalTableName, int PrimaryKeyColumnId,
    ModuleWritePolicy Policy, string Fingerprint)
{
    public static ModuleContract Build(ModuleIdentity identity, AppTable table, IReadOnlyList<AppColumn> columns)
    {
        if (identity.CrudModuleID <= 0 || identity.TableID != table.TableId || !identity.IsActive || !table.IsStandardGridSource)
            throw new InvalidOperationException("MPM: module must be active and match a registered Standard table.");
        if (!ValidIdentifier(identity.ModuleKey) || !ValidIdentifier(identity.GeneratedSymbol) ||
            !char.IsLower(identity.ModuleKey[0]) || !char.IsUpper(identity.GeneratedSymbol[0]))
            throw new InvalidOperationException("MPM: invalid module key or symbol.");
        if (identity.Revision is not { Length: 8 }) throw new InvalidOperationException("MPM: missing module revision.");
        if (columns.Any(c => c.TableId != table.TableId) || columns.Select(c => c.ColumnId).Distinct().Count() != columns.Count ||
            columns.Count(c => c.ColumnId == table.PrimaryKeyColumnId) != 1)
            throw new InvalidOperationException("MPM: invalid registered module column identities.");
        ModuleWritePolicy policy;
        try { policy = JsonSerializer.Deserialize<ModuleWritePolicy>(identity.ContractSettingsJson) ?? throw new JsonException(); }
        catch (JsonException ex) { throw new InvalidOperationException("MPM: invalid reviewed module policy JSON.", ex); }
        if (policy.Version != 1 || policy.CreateColumnIds is null || policy.UpdateColumnIds is null || policy.RequiredInsertColumnIds is null)
            throw new InvalidOperationException("MPM: version 1 create/update/required column sets are mandatory.");
        var byId = columns.ToDictionary(c => c.ColumnId);
        foreach (var column in columns)
        {
            try { SqlColumnMetadataRules.Validate(column, column.ColumnId == table.PrimaryKeyColumnId); }
            catch (MetadataValidationException ex) { throw new InvalidOperationException("MPM: invalid registered SQL column metadata.", ex); }
        }
        foreach (var set in new[] { policy.CreateColumnIds, policy.UpdateColumnIds, policy.RequiredInsertColumnIds })
        {
            if (set.Distinct().Count() != set.Length) throw new InvalidOperationException("MPM: duplicate write policy column.");
            foreach (var id in set)
            {
                if (!byId.TryGetValue(id, out var column) || id == table.PrimaryKeyColumnId || column.SqlIsIdentity != false ||
                    column.SqlIsComputed != false || column.SqlIsRowVersion != false || column.SqlIsNullable is null ||
                    column.IsReadOnly == true || column.IsDisabled == true || column.ControlType == "ROV" ||
                    string.Equals(column.ColumnName, table.SoftDeleteColumnName, StringComparison.OrdinalIgnoreCase) ||
                    string.IsNullOrWhiteSpace(column.SqlDataType) || AuditRoleMetadata.Read(column) is not null)
                    throw new InvalidOperationException($"MPM: column {id} is not a reviewed writable scalar.");
            }
        }
        if (policy.RequiredInsertColumnIds.Except(policy.CreateColumnIds).Any())
            throw new InvalidOperationException("MPM: required insert fields must be create-allowed.");
        foreach (var column in columns.Where(c => c.ColumnId != table.PrimaryKeyColumnId && c.SqlIsNullable == false &&
            c.SqlIsIdentity == false && c.SqlIsComputed == false && c.SqlIsRowVersion == false && c.SqlDefaultExpression is null && AuditRoleMetadata.Read(c) is null))
            if (!policy.RequiredInsertColumnIds.Contains(column.ColumnId))
                throw new InvalidOperationException($"MPM: non-null insert column {column.ColumnId} requires a reviewed required-field or server-owned default contract.");
        policy = policy with { CreateColumnIds = policy.CreateColumnIds.Order().ToArray(), UpdateColumnIds = policy.UpdateColumnIds.Order().ToArray(), RequiredInsertColumnIds = policy.RequiredInsertColumnIds.Order().ToArray() };
        // Fingerprint data contract facts, not Page layout or membership. Full AppColumns facts are included
        // conservatively until presentation-only metadata is split from storage/validation metadata.
        var fingerprint = Hash(new { identity.CrudModuleID, identity.TableID, identity.ModuleKey, identity.GeneratedSymbol, identity.Revision,
            table.TableName, table.PrimaryKeyColumnId, table.SoftDeleteColumnName, Policy = policy, Columns = columns.OrderBy(c => c.ColumnId).ToArray() });
        return new(identity, table.TableName, table.PrimaryKeyColumnId, policy, fingerprint);
    }
    internal static string Hash<T>(T value) => Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(value)));
    internal static bool ValidIdentifier(string value) => !string.IsNullOrWhiteSpace(value) && value.Length <= 128 &&
        Regex.IsMatch(value, @"^[A-Za-z][A-Za-z0-9]*$", RegexOptions.CultureInvariant) && SyntaxFacts.GetKeywordKind(value) == SyntaxKind.None && value is not ("constructor" or "prototype");
}


// Navigation and presentation identity belongs to the Page, never the module contract.
public sealed record PagePresentation(int PageID, int CrudModuleID, string PageKey, int GridID, int[] TabIDs, string Fingerprint)
{
    public static PagePresentation Build(FormSchemaSnapshot layout, ModuleContract contract)
    {
        var doc = layout.Document;
        var page = doc.AppPages.Single();
        if (page.PageID <= 0 || page.CrudModuleID != contract.Identity.CrudModuleID || page.PrimaryTableID != contract.Identity.TableID || !page.IsActive ||
            !ModuleContract.ValidIdentifier(page.PageKey) || !doc.Revisions.TryGetValue(page.PageID.ToString(System.Globalization.CultureInfo.InvariantCulture), out var rev) || string.IsNullOrWhiteSpace(rev))
            throw new InvalidOperationException("MPM: a committed compatible page identity is required.");
        var root = doc.AppLayoutMappings.Single(l => l.PageID == page.PageID && l.ParentLayoutID is null && l.LayoutType == "Page");
        var parent = doc.AppLayoutMappings.Single(l => l.ParentLayoutID == root.LayoutID && l.LayoutType == "Tab");
        var parentId = parent.TabID ?? throw new InvalidOperationException("MPM: missing parent TabID.");
        var children = doc.AppLayoutMappings.Where(l => l.ParentLayoutID == parent.LayoutID && l.LayoutType == "Tab").Select(l => l.TabID).OfType<int>().ToArray();
        var list = doc.AppTabs.ChildTabs.Single(t => children.Contains(t.TabID) && t.TabType == "List" && t.IsActive);
        var grid = doc.AppGrids.Single(g => g.GridID == list.GridID && g.TableID == contract.Identity.TableID && g.ExecutionMode == "Standard");
        if (parentId < 1000 || parentId % 100 != 0 || children.Distinct().Count() != children.Length || children.Any(id => id <= parentId || id - (long)parentId >= 100) ||
            !doc.AppTabs.ChildTabs.Any(t => children.Contains(t.TabID) && t.TabID == grid.OpenTabId && t.TabType == "Detail" && t.IsActive))
            throw new InvalidOperationException("MPM: invalid parent/list/detail navigation identities.");
        // Save receipts and module-aware optimistic revisions are not presentation changes.
        // Keep this layout fingerprint independent of transport state and the module rowversion.
        var presentation = doc with
        {
            Revisions = [], SaveRequestId = null,
            AppLayoutProperties = doc.AppLayoutProperties.Select(p =>
            {
                var settings = System.Text.Json.Nodes.JsonNode.Parse(p.Settings.GetRawText())!.AsObject();
                foreach (var key in new[] { "LastSaveRequestId", "LastSaveHash", "LastSaveClientKey", "LastSaveStateHash" }) settings.Remove(key);
                return p with { Settings = JsonSerializer.SerializeToElement(settings) };
            }).ToArray()
        };
        return new(page.PageID, contract.Identity.CrudModuleID, page.PageKey, grid.GridID, children.Prepend(parentId).Order().ToArray(), ModuleContract.Hash(presentation));
    }
}
