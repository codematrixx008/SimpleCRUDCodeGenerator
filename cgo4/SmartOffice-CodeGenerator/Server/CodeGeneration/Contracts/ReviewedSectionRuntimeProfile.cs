using System.Text;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.Output.Diff;

namespace CodeGenerator.Api.CodeGeneration.Contracts;

// A reviewed source contract, not proof of native target execution. Profiles are data;
// unknown or changed declarations remain blocked. Host files are never copied or generated.
internal sealed record ReviewedSectionRequirement(string ContractId, string ProfileRevision,
    string ProfileHash, string RouteKey, IReadOnlyDictionary<string,string> RequiredHostTextHashes);
internal static class ReviewedSectionRuntimeProfile
{
    private sealed record Column(int Id, string Wire, string SqlType);
    private sealed record Contract(string ContractId, int TableId, int GridId, int RowIdColumnId,
        string ModuleKey, string RouteKey, string ComponentName, int[] FormColumnIds, Dictionary<int,string> FormControls, Column[] Columns,
        SectionContextBinding[] Contexts, SectionDependency[] Dependencies, Dictionary<string,string> HostFiles);
    private sealed record Profile(int SchemaVersion, string Revision, Contract[] Contracts);
    private static readonly Lazy<(Profile Data,string Hash)> Embedded = new(Load);
    private static (Profile,string) Load()
    {
        using var stream=typeof(ReviewedSectionRuntimeProfile).Assembly.GetManifestResourceStream("ReviewedSectionRuntime.AR03.json")
            ?? throw new InvalidOperationException("Reviewed section runtime profile missing.");
        using var bytes=new MemoryStream();stream.CopyTo(bytes);
        var raw=bytes.ToArray();
        var data=JsonSerializer.Deserialize<Profile>(raw,new JsonSerializerOptions(JsonSerializerDefaults.Web));
        if(data is null || data.SchemaVersion!=1 || data.Contracts.Length==0)
            throw new InvalidOperationException("Invalid reviewed section runtime profile.");
        return (data,WorkspaceSourceReader.Hash(raw));
    }
    internal static string TextHash(string text) => WorkspaceSourceReader.Hash(Encoding.UTF8.GetBytes(text.TrimStart('\uFEFF').Replace("\r\n","\n").Replace("\r","\n")));
    internal static ReviewedSectionRequirement? Resolve(SectionGenerationPlan plan)
    {
        var (data,hash)=Embedded.Value;
        var d=plan.Definition;
        var matches=data.Contracts.Where(p=>p.TableId==d.TableId && p.GridId==d.GridId && p.RowIdColumnId==d.RowIdColumnId &&
            p.ModuleKey==d.ModuleKey && p.RouteKey==d.ExecutionRouteKey && p.ComponentName==d.ComponentName && plan.OwnerModel.TableId==d.TableId && plan.OwnerModel.PrimaryKeyColumnId==d.RowIdColumnId && d.AddEditDesignPageId is not null &&
            p.Dependencies.OrderBy(x=>x.Role,StringComparer.Ordinal).SequenceEqual((d.Dependencies??[]).OrderBy(x=>x.Role,StringComparer.Ordinal)) &&
            p.Contexts.OrderBy(x=>x.Name,StringComparer.Ordinal).SequenceEqual((d.ContextBindings??[]).OrderBy(x=>x.Name,StringComparer.Ordinal)) &&
            p.Columns.All(c=>plan.OwnerModel.Fields.Any(f=>f.ColumnId==c.Id && f.WireName==c.Wire && f.SqlDataType==c.SqlType)) &&
            plan.FormModel is not null && plan.FormModel.Fields.Where(f=>f.FormSchema is not null && !f.IsPersistedPresentation)
                .Select(f=>f.ColumnId).Order().SequenceEqual(p.FormColumnIds.Order()) &&
            p.FormControls.All(c=>plan.FormModel.Fields.Any(f=>f.ColumnId==c.Key && f.FormSchema?.GetValueOrDefault("ControlType") is string control && control==c.Value))).ToArray();
        if(matches.Length!=1)return null;
        var match=matches[0];
        return new(match.ContractId,data.Revision,hash,match.RouteKey,new SortedDictionary<string,string>(match.HostFiles,StringComparer.Ordinal));
    }
}
