using System.Text.Json;
using System.Text.RegularExpressions;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

// D10: declared module-relative dependencies for the existing section session contract.
public sealed record SectionDependency(string Role, string Path, string? Export, string? CssPrefix, int? OwnerColumnID, int? OwnerTypeColumnID, string? OwnerArgument)
{
    private static readonly string[] Roles = ["FormHook","FormSessionProps","FormSchema","Stylesheet","EntityModel","FormValues","EmptyValues","RecordService","DeleteMutation","OwnerHeaders"];
    private static InvalidOperationException Invalid(string detail) => new("CG_REBUILD_SECTION_GRID: " + detail);
    private static bool Identifier(string? s) => s is not null && Regex.IsMatch(s,@"\A[A-Za-z_][A-Za-z0-9_]{0,127}\z",RegexOptions.CultureInvariant) && s is not ("__proto__" or "prototype" or "constructor");
    public static SectionDependency[] Read(JsonElement settings)
    {
        if (settings.ValueKind != JsonValueKind.Object || !settings.TryGetProperty("Dependencies",out var rows)) return [];
        if (rows.ValueKind != JsonValueKind.Array || rows.GetArrayLength()>Roles.Length) throw Invalid("Invalid section dependencies.");
        var result = new List<SectionDependency>();
        foreach(var row in rows.EnumerateArray())
        {
            string? Text(string key) => row.ValueKind==JsonValueKind.Object && row.TryGetProperty(key,out var p) && p.ValueKind==JsonValueKind.String ? p.GetString() : null;
            int? Id(string key) => row.TryGetProperty(key,out var p) ? p.ValueKind==JsonValueKind.Number && p.TryGetInt32(out var n) && n>0 ? n : throw Invalid("Invalid owner column.") : null;
            var role=Text("Role"); var path=Text("Path"); var symbol=Text("Export"); var css=Text("CssPrefix");
            if(role is null || !Roles.Contains(role,StringComparer.Ordinal) || result.Any(d=>d.Role==role) || path is null || !Regex.IsMatch(path,@"\A(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_.-]+\.(?:ts|tsx|css)\z",RegexOptions.CultureInvariant) || path.Split('/').Any(p=>p.StartsWith('.'))) throw Invalid("Invalid or duplicate section dependency.");
            if(role=="Stylesheet" ? !path.EndsWith(".css",StringComparison.Ordinal) || css is null || !Regex.IsMatch(css,@"\Abs-[a-z][a-z0-9-]{0,63}\z") : path.EndsWith(".css",StringComparison.Ordinal) || !Identifier(symbol)) throw Invalid("Invalid dependency export or stylesheet prefix.");
            var owner=role=="EmptyValues"?Id("OwnerColumnID"):null; var type=role=="EmptyValues"?Id("OwnerTypeColumnID"):null;
            var arg=role=="DeleteMutation"?Text("OwnerArgument"):null;
            if(role=="EmptyValues" && (owner is null || owner==type) || role=="DeleteMutation" && (!Identifier(arg) || arg=="id")) throw Invalid("Invalid declared owner fields or delete argument.");
            result.Add(new(role,path,role=="Stylesheet"?null:symbol,role=="Stylesheet"?css:null,owner,type,arg));
        }
        if(result.Count==0) return [];
        foreach(var role in Roles.Take(9)) if(!result.Any(d=>d.Role==role)) throw Invalid("Missing section dependency: "+role);
        if(result.Any(d=>d.Role=="OwnerHeaders") != (result.Single(d=>d.Role=="EmptyValues").OwnerTypeColumnID is not null)) throw Invalid("OwnerHeaders must match discriminator binding.");
        return result.ToArray();
    }
    internal static SectionDependency Get(IEnumerable<SectionDependency> dependencies,string role) => dependencies.Single(d=>d.Role==role);
}
