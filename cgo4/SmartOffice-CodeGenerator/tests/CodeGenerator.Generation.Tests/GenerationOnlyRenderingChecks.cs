using System.Text;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Contracts;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

// Native fixture acceptance: real C# normalization, Scriban and staging, no SQL or
// application host. This suite must run separately from live SQL/API acceptance.
internal static class GenerationOnlyRenderingChecks
{
    internal static async Task RunAsync(string root)
    {
        static void Require(bool ok,string label) { if(!ok) throw new Exception(label); Console.WriteLine("PASS GOW-05: "+label); }
        var temp = Path.Combine(Path.GetTempPath(),"gow-render-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temp);
        try
        {
            var server=Path.Combine(temp,"Server");
            var templates=Path.Combine(root,"Server","Templates","StandardCrud");
            foreach(var path in Directory.EnumerateFiles(templates,"*",SearchOption.AllDirectories))
            {
                var target=Path.Combine(server,"Templates","StandardCrud",Path.GetRelativePath(templates,path));
                Directory.CreateDirectory(Path.GetDirectoryName(target)!);File.Copy(path,target);
            }
            var engine=new ModuleCodeGenerator(server);
            var generation=new WorkspaceGenerationPreview(engine);
            var profile=GenerationFrameworkProfile.Current;
            var outputs=new List<Dictionary<string,GeneratedFile>>();
            var catalog=new ProjectDesignScopeEntry(1100,"departments",8380,"Page","Candidate","Fixture");
            foreach(var design in new[]{"departments","departments-two-sections"})
            {
                var fixture=JsonSerializer.Deserialize<AppGenerationSnapshot>(File.ReadAllBytes(Path.Combine(root,"tests","fixtures","ar02-reverse",design+".json")))!;
                var snapshot=new ProjectGenerationSnapshot([catalog],new(){[1100]=fixture});
                var baseline=new GenerationOnlyBaseline(1,Guid.NewGuid().ToString("N"),Path.Combine(temp,"output"),"DefaultConnection",WorkspaceTargetContract.BaseProject,snapshot.MetadataFingerprint(),GenerationOnlyScope.Fingerprints(snapshot),[]);
                var empty=await generation.BuildOutputCandidateAsync(snapshot,baseline,new());
                Require(empty.Artifacts.Files().Length==0,"unchanged initial scope emits no files: "+design);
                var candidate=await generation.BuildOutputCandidateAsync(snapshot,baseline,new(IncludePageIds:[1100]));
                Require(candidate.RenderedDesigns==1 && candidate.CacheHits==0,"changed metadata renders natively: "+design);
                var repeat=await generation.BuildOutputCandidateAsync(snapshot,baseline,new(IncludePageIds:[1100]));
                Require(repeat.RenderedDesigns==0 && repeat.CacheHits==1 && repeat.Artifacts.Files().SequenceEqual(candidate.Artifacts.Files()),"unchanged native bytes reused after validation: "+design);
                var isolated=await generation.BuildOutputCandidateAsync(snapshot,baseline with { WorkspaceId=Guid.NewGuid().ToString("N") },new(IncludePageIds:[1100]));
                Require(isolated.RenderedDesigns==1 && isolated.CacheHits==0,"workspace render cache isolation: "+design);
                var authoritative=await generation.BuildOutputCandidateAsync(snapshot,baseline,new(IncludePageIds:[1100]),useRenderCache:false);
                Require(authoritative.RenderedDesigns==1 && authoritative.CacheHits==0 && authoritative.Artifacts.Files().SequenceEqual(candidate.Artifacts.Files()),"authoritative publication bypasses render cache: "+design);
                var files=candidate.Artifacts.Files().ToDictionary(f=>f.RelativePath,StringComparer.Ordinal);
                outputs.Add(files);
                Require(files.Values.Count(f=>f.TemplateId.StartsWith('R'))==14&&files.Values.Count(f=>f.TemplateId.StartsWith('B'))==9,"23 canonical files: "+design);
                Require(candidate.Issues.All(i=>i.Code!="OUTPUT_FRAMEWORK"&&i.Code!="OUTPUT_MODEL"&&i.Code!="OUTPUT_MODULE_INCOMPLETE"),"profile and canonical dependency validation: "+design+" "+string.Join(";",candidate.Issues.Select(i=>i.Message)));
                Require(files.Keys.All(FreshWorkspacePolicy.AllowsOutputSource)&&files.Keys.All(p=>!FreshWorkspacePolicy.IsShared(p)),"only reviewed output paths, no fake host files: "+design);
                var raw=await engine.RenderAsync(GenerationMetadataBuilder.Build(fixture,1100));
                Require(raw.All(f=>files.TryGetValue(f.RelativePath,out var actual)&&actual.Content==f.Content),"same canonical renderer bytes: "+design);
                using var bundle=JsonDocument.Parse(files["integration/registrations.json"].Content);
                var module=bundle.RootElement.GetProperty("modules")[0];
                Require(module.GetProperty("pageId").GetInt32()==1100&&module.GetProperty("moduleKey").GetString()=="departments"&&module.GetProperty("di").GetArrayLength()==2,"metadata-derived DI/menu/grid: "+design);
                using var manifest=JsonDocument.Parse(files["GenerationManifest.json"].Content);
                var entries=manifest.RootElement.GetProperty("files").EnumerateArray().ToArray();
                Require(entries.Length==files.Count-1&&entries.All(e=>e.GetProperty("relativePath").GetString()!="GenerationManifest.json"),"manifest excludes itself: "+design);
                foreach(var entry in entries)
                {
                    var path=entry.GetProperty("relativePath").GetString()!;
                    Require(WorkspaceSourceReader.Hash(Encoding.UTF8.GetBytes(files[path].Content))==entry.GetProperty("sha256").GetString(),"manifest hash: "+path);
                }
                var privateRoot=Path.Combine(temp,"private",baseline.WorkspaceId);
                var run=await StagingFileWriter.WriteOutputAsync(privateRoot,files.Values.ToArray(),default,new{baseline.WorkspaceId});
                Require(run.StartsWith(Path.Combine(privateRoot,"staging"),StringComparison.Ordinal)&&File.Exists(Path.Combine(run,"preview-manifest.json")),"isolated private staging");
                Require(files.Values.All(f=>File.ReadAllBytes(Path.Combine(run,f.RelativePath)).SequenceEqual(Encoding.UTF8.GetBytes(f.Content))),"exact staged bytes");
                Require(!Directory.Exists(baseline.OutputRoot),"no output folder write and no real project");
                Require(!Directory.Exists(Path.Combine(temp,"BootstrapSource")),"no bootstrap reference in renderer root");
            }
            var sourceTemplate=Path.Combine(server,"Templates/StandardCrud/React/Module.sbn");
            var templateBytes=File.ReadAllBytes(sourceTemplate);
            try
            {
                var fixture=JsonSerializer.Deserialize<AppGenerationSnapshot>(File.ReadAllBytes(Path.Combine(root,"tests/fixtures/ar02-reverse/departments.json")))!;
                var snapshot=new ProjectGenerationSnapshot([catalog],new(){[1100]=fixture});
                var baseline=new GenerationOnlyBaseline(1,"cache-template-test",Path.Combine(temp,"output"),"DefaultConnection",WorkspaceTargetContract.BaseProject,snapshot.MetadataFingerprint(),GenerationOnlyScope.Fingerprints(snapshot),[]);
                await generation.BuildOutputCandidateAsync(snapshot,baseline,new(IncludePageIds:[1100]));
                File.AppendAllText(sourceTemplate,"\n// Native cache invalidation probe\n");
                var invalidated=await generation.BuildOutputCandidateAsync(snapshot,baseline,new(IncludePageIds:[1100]));
                Require(invalidated.RenderedDesigns==1 && invalidated.CacheHits==0,"template-byte changes invalidate rendered artifacts");
            }
            finally { File.WriteAllBytes(sourceTemplate,templateBytes); }
            var changed=outputs[0].Values.Where(f=>f.TemplateId.StartsWith('R')||f.TemplateId.StartsWith('B')).Where(f=>outputs[1][f.RelativePath].Content!=f.Content).Select(f=>f.TemplateId).Order().ToArray();
            Require(changed.SequenceEqual(new[]{"R05","R09"}),"layout-only delta is form and detail hook");
            var repo=outputs[0].Values.Single(f=>f.TemplateId=="B05").Content;
            Require(repo.Contains("Save(null, values, ct)")&&repo.Contains("Save(id, values, ct)")&&repo.Contains("const string insertSql")&&repo.Contains("const string updateSql"),"Repository SQL/Save correction preserved");
            var unknown=profile.Validate([new("R05","client/src/modules/test/form/TestDetailForm.tsx","import { BsUnknownControl } from 'my-bs-controls';\n")],[]);
            Require(unknown.Errors.Length>0,"unknown framework export rejected");
            var owner=profile.Validate([new("R05","client/src/modules/test/form/TestDetailForm.tsx","<UnavailableOwnerSectionGrid collapsible={false} />")],[]);
            Require(owner.Errors.Any(e=>e.Contains("owner-collapse")),"unsupported owner collapse rejected");
            var missing=profile.Validate([new("R05","client/src/modules/test/form/TestDetailForm.tsx","import { Missing } from '../model/TestModel';"),new("R03","client/src/modules/test/model/TestModel.ts","export type Present = string;")],[]);
            Require(missing.Errors.Any(e=>e.Contains("lacks named export")),"missing generated dependency export rejected");
            var external=profile.Validate([new("SG01","client/src/modules/test/sections/Test.tsx","import { External } from '../form/External';")],["client/src/modules/test/form/External.tsx"]);
            Require(external.Errors.Length==0&&external.Requirements.Any(r=>r.Kind=="DeclaredExternalSource"),"registered external source reported, not fabricated");
            Require(!FreshWorkspacePolicy.AllowsSource("integration/registrations.json")&&!FreshWorkspacePolicy.AllowsOperation("GenerationManifest.json")&&!FreshWorkspacePolicy.AllowsOutputSource(SharedRegistrationComposer.Program),"output paths never widen Existing apply policy");
            var accumulator=new ProjectArtifactAccumulator(true);
            accumulator.Add(new("GOW01","integration/registrations.json","{}"),1100);
            try { accumulator.Add(new("GOW01","integration/registrations.json","different"),1101); throw new Exception("Conflicting bundle accepted"); }
            catch(WorkspaceException ex) when(ex.Code=="PROJECT_ARTIFACT_COLLISION") { }
            Require(true,"conflicting descriptor bytes rejected");
            // GBC: a reviewed profile must match the saved route, contexts, fields and dependency roles.
            var contractJson=JsonDocument.Parse(File.ReadAllText(Path.Combine(root,"src/catalogs/related-section-contracts.json"))).RootElement[0];
            var dependencies=SectionDependency.Read(JsonSerializer.SerializeToElement(new { Dependencies=contractJson.GetProperty("dependencies") }));
            var contexts=SectionContextBinding.Read(JsonSerializer.SerializeToElement(new { ContextBindings=contractJson.GetProperty("contexts") }));
            var baseModel=GenerationMetadataBuilder.Build(JsonSerializer.Deserialize<AppGenerationSnapshot>(File.ReadAllBytes(Path.Combine(root,"tests/fixtures/ar02-reverse/departments.json")))!,1100);
            var formIds=contractJson.GetProperty("formColumnIds").EnumerateArray().Select(x=>x.GetInt32()).ToHashSet();
            var ownerFields=contractJson.GetProperty("columns").EnumerateArray().Select(x=>baseModel.Fields[0] with {
                ColumnId=x.GetProperty("id").GetInt32(), WireName=x.GetProperty("wire").GetString()!, SqlDataType=x.GetProperty("sqlType").GetString(),
                FormSchema=formIds.Contains(x.GetProperty("id").GetInt32()) ? new Dictionary<string,object>{{"ControlType",x.GetProperty("id").GetInt32() switch {83303=>"CMB",83304=>"TXA",83305=>"CHK",_=>"TXT"}}} : null, FormReadOnly=false }).ToArray();
            var definition=new SectionGridDefinition(3,"fixture",1300,"addresses","PostalAddressesRelatedSection",8330,1006,83301,2,contexts,dependencies,"OwnerAddresses");
            var ownerModel=baseModel with { TableId=8330, PrimaryKeyColumnId=83301, Fields=ownerFields, ModuleKey="addresses" };
            var plan=new SectionGenerationPlan(definition,ownerModel,ownerModel,"AddressesaddeditSectionCrudForm");
            var reviewed=ReviewedSectionRuntimeProfile.Resolve(plan);
            Require(reviewed is not null && reviewed.RequiredHostTextHashes.Count>=dependencies.Select(d=>d.Path).Distinct().Count(),"reviewed specialized source obligations");
            Require(ReviewedSectionRuntimeProfile.Resolve(plan with { Definition=definition with { ExecutionRouteKey="ChangedRoute" } }) is null,"changed execution route rejected");
            Require(ReviewedSectionRuntimeProfile.Resolve(plan with { Definition=definition with { Dependencies=dependencies.Skip(1).ToArray() } }) is null,"unknown dependency shape rejected");
            Require(ReviewedSectionRuntimeProfile.Resolve(plan with { FormModel=ownerModel with { Fields=ownerFields.Take(2).ToArray() } }) is null,"changed selected form contract rejected");
            Require(ReviewedSectionRuntimeProfile.Resolve(plan with { Definition=definition with { ContextBindings=[] } }) is null,"changed owner context rejected");
            var tabs=baseModel with { AdditionalDetailTabs=[new AdditionalDetailTab(9999,"Extra","Extra",true)] };
            Require(SharedRegistrationComposer.Describe(tabs).TabIds.SequenceEqual(tabs.AllTabIds)&&tabs.AllTabIds.Contains(9999),"additional detail tab included in registration identity");
            var reference=Path.Combine(root,"..","BootstrapSource");
            if(Directory.Exists(reference) && reviewed is not null)
                foreach(var required in reviewed.RequiredHostTextHashes) Require(ReviewedSectionRuntimeProfile.TextHash(File.ReadAllText(Path.Combine(reference,required.Key)))==required.Value,"specialized reference provenance: "+required.Key);
            if(Directory.Exists(reference))
                foreach(var pair in profile.SourceHashes) Require(WorkspaceSourceReader.Hash(File.ReadAllBytes(Path.Combine(reference,pair.Key)))==pair.Value,"profile provenance: "+pair.Key);
        }
        finally { Directory.Delete(temp,true); }
    }
}
