using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;
using CodeGenerator.Api.Models.Designer;
using Microsoft.Data.SqlClient;

namespace CodeGenerator.Api.Repositories;

/// <summary>
/// Reconciles an interrupted response under the same metadata lock as Final Save.
/// Receipts live on the saved placements; no separate workspace or journal is needed.
/// A later edit invalidates the old receipt and produces a conflict rather than a new insert.
/// </summary>
internal static class DesignerSaveReceipt
{
    private const string RequestIdKey = "LastSaveRequestId";
    private const string HashKey = "LastSaveHash";
    private const string ClientKey = "LastSaveClientKey";
    private const string StateHashKey = "LastSaveStateHash";

    private static string Fingerprint(DesignerDocument request) =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(request)));

    private static string? ReadString(JsonElement settings, string key) =>
        settings.ValueKind == JsonValueKind.Object && settings.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString() : null;

    public static DesignerDocument Stamp(DesignerDocument request, DesignerDocument allocated)
    {
        var layouts = allocated.AppLayoutMappings.ToDictionary(row => row.LayoutID);
        var fingerprint = Fingerprint(request);
        return allocated with
        {
            AppLayoutProperties = allocated.AppLayoutProperties.Select(row =>
            {
                var settings = JsonNode.Parse(row.Settings.GetRawText())!.AsObject();
                settings.Remove(RequestIdKey);
                settings.Remove(HashKey);
                settings.Remove(ClientKey);
                settings.Remove(StateHashKey);
                if (request.SaveRequestId is Guid requestId)
                {
                    settings[ClientKey] = layouts[row.LayoutID].ClientKey;
                    if (CodeGenerator.Api.Services.Designer.DesignerRootRules.IsRoot(layouts[row.LayoutID].LayoutType))
                    {
                        settings[RequestIdKey] = requestId.ToString();
                        settings[HashKey] = fingerprint;
                    }
                }
                return row with { Settings = JsonSerializer.SerializeToElement(settings) };
            }).ToArray(),
        };
    }

    // The request hash alone is not enough: another metadata writer may change the
    // committed page without touching its receipt. Hash the relational state as well.
    private static async Task<string> StateFingerprintAsync(DesignerWriteContext db, DesignerDocument document)
    {
        var normalized = document with
        {
            Revisions = [],
            AppLayoutProperties = document.AppLayoutProperties.Select(row =>
            {
                var settings = JsonNode.Parse(row.Settings.GetRawText())!.AsObject();
                settings.Remove(StateHashKey);
                return row with { Settings = JsonSerializer.SerializeToElement(settings) };
            }).ToArray(),
        };
        if (document.AppPages.Single().CrudModuleID is not int moduleId) return Fingerprint(normalized);
        var moduleRevision = await db.ScalarAsync<byte[]>("SELECT Revision FROM dbo.AppCrudModules WHERE CrudModuleID=@ModuleId;", new { ModuleId = moduleId });
        if (moduleRevision is not { Length: 8 }) throw new MetadataValidationException("MPM bound module revision is missing.");
        return Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new { Document = normalized, ModuleRevision = moduleRevision })));
    }

    public static async Task SealAsync(DesignerWriteContext db, DesignerDocument document)
    {
        var root = document.AppLayoutMappings.Single(row => row.ParentLayoutID is null);
        var property = document.AppLayoutProperties.Single(row => row.LayoutID == root.LayoutID);
        var settings = JsonNode.Parse(property.Settings.GetRawText())!.AsObject();
        if (!settings.ContainsKey(RequestIdKey)) return;
        settings[StateHashKey] = await StateFingerprintAsync(db, document);
        await db.ExecuteAsync("""
            UPDATE dbo.AppLayoutProperties SET LayoutSettingsJson = @Json
            WHERE LayoutID = @LayoutID;
            """, new { property.LayoutID, Json = settings.ToJsonString() });
    }

    public static async Task<DesignerDocument[]?> TryReplayAsync(DesignerWriteContext db,
        SqlConnection connection, SqlTransaction transaction, DesignerDocument request, CancellationToken cancellationToken)
    {
        if (request.SaveRequestId is not Guid requestId) return null;
        var expected = Fingerprint(request);
        var saved = new List<DesignerDocument>();
        var matching = 0;
        foreach (var page in request.AppPages)
        {
            // New IDs are resolved by the unique page key, existing IDs by their actual identity.
            var pageIds = await db.IdsAsync("""
                SELECT PageID FROM dbo.AppPages
                WHERE (@PageID > 0 AND PageID = @PageID)
                   OR (@PageID < 0 AND PageKey = @PageKey);
                """, page);
            if (pageIds.Length != 1) continue;
            var stored = await DesignerReadRepository.ReadAsync(connection, transaction, pageIds[0], cancellationToken);
            if (stored is null) continue;
            var root = stored.AppLayoutMappings.Single(row => row.ParentLayoutID is null);
            var rootSettings = stored.AppLayoutProperties.SingleOrDefault(row => row.LayoutID == root.LayoutID);
            if (rootSettings is null || ReadString(rootSettings.Settings, RequestIdKey) != requestId.ToString()) continue;
            if (ReadString(rootSettings.Settings, HashKey) != expected ||
                ReadString(rootSettings.Settings, StateHashKey) != await StateFingerprintAsync(db, stored))
                throw new MetadataConflictException();
            matching++;
            var byLayout = stored.AppLayoutProperties.ToDictionary(row => row.LayoutID);
            var layouts = stored.AppLayoutMappings.Select(row => row with
            {
                ClientKey = ReadString(byLayout[row.LayoutID].Settings, ClientKey)
                    ?? throw new MetadataValidationException("Incomplete saved request receipt."),
            }).ToArray();
            saved.Add(stored with { AppLayoutMappings = layouts });
        }
        if (matching != 0 && matching != request.AppPages.Length) throw new MetadataConflictException();
        if (matching != request.AppPages.Length) return null;
        if (request.DeletedPageIDs.Length > 0)
        {
            var remaining = await db.IdsAsync("SELECT PageID FROM dbo.AppPages WHERE PageID IN @Ids;", new { Ids = request.DeletedPageIDs });
            if (remaining.Length > 0)
            {
                if (matching > 0) throw new MetadataConflictException();
                return null;
            }
        }
        // A deletion-only replay has no surviving receipt. Absence confirms the requested end state;
        // it does not perform any additional write.
        if (saved.SelectMany(item => item.AppLayoutMappings).Select(row => row.ClientKey).Order()
            .SequenceEqual(request.AppLayoutMappings.Select(row => row.ClientKey).Order())) return saved.ToArray();
        throw new MetadataConflictException();
    }
}
