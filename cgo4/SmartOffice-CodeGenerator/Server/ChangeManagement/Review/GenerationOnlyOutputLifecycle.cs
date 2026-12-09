using System.Text;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Validators;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.CodeGeneration.Output;

// Mode-specific approval adapter. Rendering, ownership snapshots, locking and durable
// transactions remain owned by the existing shared services.
public sealed class GenerationOnlyOutputLifecycle(WorkspaceService workspaces, LocalWorkspaceSetupService setup,
    WorkspaceStore store, WorkspaceLockManager locks, WorkspaceGenerationPreview generator, GenerationMetadataReader metadata,
    WorkspaceSourceReader sources, WorkspacePathValidator paths, WorkspaceManifestStore manifests, GeneratedSnapshotStore snapshots, ThreeWayComparisonService comparison,
    WorkspacePreviewCache cache, WorkspaceSourceValidator validator, WorkspaceTransactionJournal journals,
    WorkspaceBackupService backups, WorkspaceTransactionExecutor executor, WorkspaceCapacityLimits limits)
{
    private static string Fingerprint(object value) => GenerationPlanner.Fingerprint(value);

    internal WorkspaceContext Active(string id, int? revision = null)
    {
        var active = setup.Status().ActiveWorkspace;
        if (active is null || !WorkspaceModes.IsOutput(active) || active.WorkspaceId != id || revision is not null && active.Revision != revision)
            throw new WorkspaceException("STALE_WORKSPACE", "Select the active Generation Only workspace.", 409);
        return workspaces.GetForSession(id, active.Revision);
    }

    private string? MembershipHash(WorkspaceContext w) => WorkspaceTransactionExecutor.CurrentHash(paths.State(w, FreshWorkspacePolicy.OutputMembership));

    private void RefreshDescriptor(WorkspaceContext w, List<WorkspaceChange> changes, Dictionary<string,byte[]> generated,
        Dictionary<string,byte[]> proposed, WorkspaceManifest manifest, IReadOnlySet<string>? merged = null)
    {
        var descriptor = changes.SingleOrDefault(c => c.RelativePath == "GenerationManifest.json");
        if (descriptor is null) return;
        var applied = changes.Where(c => c.Operation != "Retire" && c.RelativePath != descriptor.RelativePath).ToDictionary(c => c.RelativePath,c =>
        {
            var b = merged?.Contains(c.ChangeId) == true ? proposed[c.ChangeId] :
                c.Status == "PreserveDeveloperChange" ? sources.Read(w,c.RelativePath).Bytes! : generated[c.ChangeId];
            return (WorkspaceSourceReader.Hash(b),b.Length);
        },StringComparer.Ordinal);
        var text = GenerationOnlyBundle.PublicationManifest(descriptor.GeneratedContent,applied);
        var bytes = Encoding.UTF8.GetBytes(text); var hash = WorkspaceSourceReader.Hash(bytes);
        var owner = manifest.Artifacts.GetValueOrDefault(descriptor.ArtifactId);
        var status = owner is null ? descriptor.CurrentHash is null ? "Create" : "Untracked" : descriptor.CurrentHash is null ? "DeletedExternally" :
            descriptor.CurrentHash == hash ? "Unchanged" : descriptor.CurrentHash == owner.GeneratedHash ? "Update" : "Conflict";
        changes[changes.IndexOf(descriptor)] = descriptor with { GeneratedContent=text,GeneratedHash=hash,Status=status };
        generated[descriptor.ChangeId] = bytes; proposed[descriptor.ChangeId] = bytes;
    }

    public async Task<WorkspaceModelPreviewResult> PreviewAsync(string id, int revision, GenerationOnlyIntent intent, CancellationToken ct)
    {
        var w = Active(id, revision);
        using var lease = await locks.AcquireAsync(w, ct);
        Active(id, revision);
        if (journals.List(w).Any(j => j.State is "Pending" or "RecoveryConflict"))
            throw new WorkspaceException("OUTPUT_RECOVERY_REQUIRED", "Recover interrupted output publication before generating.", 409);
        var manifest = manifests.Read(w);
        var manifestHash = manifests.Fingerprint(w);
        var membershipHash = MembershipHash(w);
        var raw = await generator.GenerateOutputPreviewAsync(metadata, w, sources, store, intent, ct, stage: false);
        var retirement = FreshSectionRename.ResolveOutput(w,sources,manifest,raw.Files,(intent.RetirePageIds ?? []).ToHashSet(),ct);
        raw = raw with { ProjectIssues = [..raw.ProjectIssues ?? [],..retirement.Issues] };
        var provenance = raw.Files.ToDictionary(f => f.RelativePath, f => f.ContributorPageIds ?? [], StringComparer.Ordinal);
        var bundle = GenerationOnlyBundle.RetainPublished(w, raw.Files.Select(f => new GeneratedFile(f.TemplateId, f.RelativePath, f.GeneratedContent, f.OwnerDesignPageId)).ToArray(),
            path => provenance.GetValueOrDefault(path) ?? [], manifest, snapshots,retirement.Retired.Select(r=>r.ArtifactId).ToHashSet(),raw.MetadataRevision);
        raw = raw with { Files = WorkspaceModelPreview.Compare(w, sources, bundle.Files, ct, advisory:true,exactGeneratedBytes:true)
            .Select(f => f with { ContributorPageIds = bundle.Contributors.GetValueOrDefault(f.RelativePath) ?? [] }).ToArray() };
        var diagnostics = new List<GenerationDiagnostic>();
        if(!paths.OutputPublicationEnabled)diagnostics.Add(new("OUTPUT_PUBLISH_DISABLED","info","Output saving is disabled on this host; generated downloads remain available."));
        var known = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var bytes = new Dictionary<string,byte[]>(StringComparer.Ordinal);
        var proposed = new Dictionary<string,byte[]>(StringComparer.Ordinal);
        var changes = new List<WorkspaceChange>();
        var display = new List<ModelPreviewChange>();
        var existingByPath = manifest.Artifacts.Values.ToDictionary(a => a.RelativePath, StringComparer.OrdinalIgnoreCase);
        var retired = retirement.Retired;
        try { FreshSectionRename.ValidateOutputReferences(w,sources,retired,raw.Files,ct,retired.ToDictionary(r=>r.RelativePath,r=>WorkspaceSourceReader.Decode(snapshots.Read(w,r.GeneratedHash)).Text!,StringComparer.Ordinal)); }
        catch (WorkspaceException ex)
        {
            raw = raw with { ProjectIssues = [..raw.ProjectIssues ?? [],..retired.Select(r=>new ProjectPreviewIssue(ex.Code,ex.Message,GenerationOnlyBundle.Owner(r.ArtifactId)))] };
        }
        foreach(var prior in retired)
        {
            var current=sources.Read(w,prior.RelativePath);
            if(current.Exists && (current.Hash!=prior.AppliedHash || current.Hash!=prior.GeneratedHash))
                throw new WorkspaceException("STALE_OUTPUT","Section changed during retirement review.",409);
            var retirementChangeId=Fingerprint(new { w.WorkspaceId,prior.ArtifactId,prior.RelativePath,Operation="Retire" });
            var empty=Array.Empty<byte>(); var hash=WorkspaceSourceReader.Hash(empty);
            bytes.Add(retirementChangeId,empty);proposed.Add(retirementChangeId,empty);
            changes.Add(new(retirementChangeId,prior.ArtifactId,prior.RelativePath,"Retire",current.Hash,hash,current.Text,"",null,current.Text,Operation:"Retire"));
            display.Add(new(prior.ArtifactId.Split('.').Last(),prior.RelativePath,"Retire",current.Text,"",current.Hash,hash,retirementChangeId,BaselineContent:current.Text,Ownership:prior.Ownership,OwnerDesignPageId:GenerationOnlyBundle.Owner(prior.ArtifactId)));
        }
        foreach (var f in raw.Files)
        {
            ct.ThrowIfCancellationRequested();
            WorkspacePathValidator.ValidateSourcePath(w,f.RelativePath);
            var artifact = FreshWorkspacePolicy.IsOutputBundle(f.RelativePath) ? FreshWorkspacePolicy.OutputArtifactId(f.RelativePath) :
                FreshWorkspacePolicy.ArtifactId(f.OwnerDesignPageId ?? f.ContributorPageIds?.FirstOrDefault() ?? 0, f.TemplateId, f.RelativePath, f.OwnerDesignPageId);
            if (!known.Add(artifact)) throw new WorkspaceException("OUTPUT_ARTIFACT", "Duplicate output identity.");
            var owner = manifest.Artifacts.GetValueOrDefault(artifact);
            if(owner is not null && owner.RelativePath!=f.RelativePath && retired.Any(r=>r.ArtifactId==artifact && r.RelativePath==owner.RelativePath)) owner=null;
            if (owner is not null && owner.RelativePath != f.RelativePath || existingByPath.TryGetValue(f.RelativePath,out var prior) && prior.ArtifactId != artifact)
                raw = raw with { ProjectIssues = [..raw.ProjectIssues ?? [],new ProjectPreviewIssue("OUTPUT_OWNERSHIP","Artifact path or identity changed; explicit retirement/adoption review required: " + (owner?.RelativePath??"unowned") + " -> " + f.RelativePath,f.OwnerDesignPageId)] };
            var ancestor = owner is null ? null : WorkspaceSourceReader.Decode(snapshots.Read(w,owner.GeneratedHash)).Text;
            // Exact byte comparison, not line-ending-normalized equivalence. A reviewed
            // bundle manifest describes generated bytes; developer edits are never silently adopted.
            var status = owner is null ? f.OriginalHash is null ? "Create" : "Untracked" :
                f.OriginalHash is null ? "DeletedExternally" :
                f.OriginalHash == f.GeneratedHash ? "Unchanged" :
                f.OriginalHash == owner.GeneratedHash ? "Update" :
                f.GeneratedHash == owner.GeneratedHash ? "PreserveDeveloperChange" : "Conflict";
            string? merged = null;
            if(retired.Length==0 && status=="Conflict" && ancestor is not null && !FreshWorkspacePolicy.IsOutputBundle(f.RelativePath) && !FreshWorkspacePolicy.IsSql(f.RelativePath))
            {
                var result=comparison.Compare(ancestor,f.OriginalContent,f.GeneratedContent);
                if(result.Status=="Merge" && result.MergedText is not null) { status="Merge"; merged=result.MergedText; }
            }
            var changeId = Fingerprint(new { w.WorkspaceId, artifact, f.RelativePath });
            var generated = Encoding.UTF8.GetBytes(f.GeneratedContent);
            if (WorkspaceSourceReader.Hash(generated) != f.GeneratedHash) throw new WorkspaceException("OUTPUT_BYTES", "Generated hash mismatch.");
            bytes.Add(changeId,generated);
            proposed.Add(changeId,merged is null?generated:WorkspaceSourceReader.Encode(merged,sources.Read(w,f.RelativePath)));
            if(proposed[changeId].Length>WorkspaceSourceReader.MaximumFileBytes)throw new WorkspaceException("SOURCE_SIZE","Reviewed merge exceeds file capacity.");
            changes.Add(new(changeId,artifact,f.RelativePath,status,f.OriginalHash,f.GeneratedHash,f.OriginalContent,f.GeneratedContent,merged,ancestor));
            display.Add(f with { ChangeId=changeId, Status=status switch { "Create"=>"New", "Update"=>"Modified", _=>status }, BaselineContent=ancestor, MergedContent=merged, Ownership=owner?.Ownership??"Untracked" });
        }
        RefreshDescriptor(w,changes,bytes,proposed,manifest);
        display = display.Select(f => changes.Single(c => c.ChangeId == f.ChangeId) is var c ? f with { GeneratedContent=c.GeneratedContent,GeneratedHash=c.GeneratedHash,Status=c.Status switch { "Create"=>"New", "Update"=>"Modified", _=>c.Status } } : f).ToList();
        var missing = manifest.Artifacts.Values.Where(a => !known.Contains(a.ArtifactId) && !retired.Any(r=>r.ArtifactId==a.ArtifactId)).ToArray();
        // No implicit retirement. A complete ZIP must not omit prior published members.
        if (missing.Length != 0) diagnostics.Add(new("OUTPUT_RETIREMENT_REVIEW","error","Previously published artifacts are outside this candidate. No automatic deletion. Review " + missing.Length + " retained paths: " + string.Join(", ",missing.Select(m=>m.RelativePath).Order(StringComparer.Ordinal).Take(30))));
        var changed = changes.Where(c => c.Status is not ("Unchanged" or "PreserveDeveloperChange")).ToArray();
        var changedSet = changed.Select(c => c.ChangeId).ToHashSet(StringComparer.Ordinal);
        var sourceChanges = changes.Where(c => !FreshWorkspacePolicy.IsOutputBundle(c.RelativePath)).ToArray();
        var groups = ProjectChangeSelection.Build(sourceChanges, display.Where(f => !FreshWorkspacePolicy.IsOutputBundle(f.RelativePath)).ToArray(), raw.Dependencies ?? [], raw.ProjectIssues ?? [],outputOnly:true);
        diagnostics.AddRange(groups.Diagnostics);
        var byId = groups.Changes.ToDictionary(c => c.ChangeId);
        changes = changes.Select(c => byId.GetValueOrDefault(c.ChangeId) ?? c with { RequiredChangeIds = [], GroupId = "output-descriptors" }).ToList();
        limits.Validate(changes.Count,bytes.Values.Sum(b=>(long)b.Length),artifacts:true);
        limits.Validate(changes.Count,proposed.Values.Sum(b=>(long)b.Length),artifacts:true);
        if (changes.Count!=0)
        {
            try
            {
                foreach (var group in changes.Where(c => c.Operation != "Retire" && !FreshWorkspacePolicy.IsOutputBundle(c.RelativePath)).GroupBy(c => c.GroupId))
                {
                    try { await validator.ValidateBatchAsync(group.Select(c => (c.RelativePath,c.GeneratedContent)),ct); }
                    catch (WorkspaceException ex) { diagnostics.Add(new(ex.Code,"error",ex.Message,group.Key)); }
                }
                foreach(var c in changes.Where(c=>FreshWorkspacePolicy.IsOutputBundle(c.RelativePath)&&c.RelativePath.EndsWith(".json",StringComparison.Ordinal)))
                    using(JsonDocument.Parse(c.GeneratedContent)) { }
            }
            catch (WorkspaceException ex) { diagnostics.Add(new(ex.Code,"error",ex.Message)); }
            catch (JsonException) { diagnostics.Add(new("OUTPUT_DESCRIPTOR","error","Invalid generated integration descriptor.")); }
        }
        if (manifestHash != manifests.Fingerprint(w) || membershipHash != MembershipHash(w)) throw new WorkspaceException("STALE_MANIFEST","Output ownership changed; generate again.",409);
        foreach (var c in changes) if (sources.Read(w,c.RelativePath).Hash != c.CurrentHash) throw new WorkspaceException("STALE_OUTPUT","Output changed during review.",409);
        Active(id,revision);
        var plan = raw.HostFingerprint ?? throw new WorkspaceException("OUTPUT_FINGERPRINT","Missing output plan.");
        var view = new WorkspaceChangeSet(Guid.NewGuid().ToString("N"),id,revision,Fingerprint(new { plan,manifestHash,membershipHash,changes,diagnostics }),plan,DateTimeOffset.UtcNow.AddMinutes(20),changes,diagnostics,Scope:"Project",Groups:groups.Groups);
        var pages = bundle.Files.Where(f=>!FreshWorkspacePolicy.IsOutputBundle(f.RelativePath)).Select(f=>f.OwnerDesignPageId).OfType<int>().Distinct().Order().ToArray();
        cache.AddOutput(new(new(id,revision,new([],[])),w,view,manifestHash,new Dictionary<string,string?> { [FreshWorkspacePolicy.OutputMembership]=membershipHash },bytes,proposed,OutputIntent:intent,OutputPageIds:pages,OutputMetadataFingerprint:raw.MetadataRevision));
        var valid = changes.Count>0 && !diagnostics.Any(d=>d.Severity=="error" && d.GroupId is null);
        return raw with { Files=display.ToArray(),Approval=view,CanExport=valid,CanPublish=valid && changed.Length>0 && paths.OutputPublicationEnabled,CanApply=false };
    }

    private RetainedWorkspacePreview Approval(string id,string previewId,string fingerprint)
    {
        var p=cache.Get(previewId,id,fingerprint);
        if (p.OutputIntent is null || !WorkspaceModes.IsOutput(p.Workspace) || p.IsFresh) throw new WorkspaceException("OUTPUT_MODE","Output approval required.",409);
        Active(id,p.Workspace.Revision);
        if (p.View.Diagnostics.Any(d=>d.Severity=="error" && d.GroupId is null) || p.View.Changes.Count==0) throw new WorkspaceException("OUTPUT_BLOCKED","Review output diagnostics before exporting or saving.");
        return p;
    }

    // File actions accept a retained artifact identity, never a browser-supplied path.
    internal string FilePath(string id,string previewId,string fingerprint,string changeId)
    {
        var p=cache.Get(previewId,id,fingerprint);
        if(p.OutputIntent is null || !WorkspaceModes.IsOutput(p.Workspace) || p.IsFresh)
            throw new WorkspaceException("OUTPUT_MODE","Output approval required.",409);
        var w=Active(id,p.Workspace.Revision);
        var c=p.View.Changes.SingleOrDefault(x=>x.ChangeId==changeId)
            ?? throw new WorkspaceException("OUTPUT_SELECTION","Unknown output file.",404);
        return paths.Source(w,c.RelativePath);
    }

    public async Task<WorkspaceChangeSet> ResolveAsync(WorkspaceResolveRequest request,CancellationToken ct)
    {
        var w=Active(request.WorkspaceId);
        using var lease=await locks.AcquireAsync(w,ct);
        var p=Approval(request.WorkspaceId,request.PreviewId,request.Fingerprint);
        if(p.View.Changes.Any(c=>c.Operation=="Retire")) throw new WorkspaceException("OUTPUT_MERGE","A section rename requires exact reviewed replacement files; finish it before manual merges.");
        var resolution=request.Resolution ?? throw new WorkspaceException("OUTPUT_MERGE","Submit a reviewed resolution.");
        var c=p.View.Changes.SingleOrDefault(x=>x.ChangeId==resolution.ChangeId)
            ?? throw new WorkspaceException("OUTPUT_SELECTION","Unknown output file.",404);
        var reset = resolution.Choice == "AcceptGenerated" && resolution.MergedContent is null && c.Status == "Merge";
        var text = reset ? c.GeneratedContent : resolution.MergedContent;
        if(c.Status is not ("Conflict" or "Merge" or "Untracked") ||
            c.Operation!="Write" || c.ContentKind!="Text" || FreshWorkspacePolicy.IsOutputBundle(c.RelativePath) ||
            FreshWorkspacePolicy.IsSql(c.RelativePath) || !reset && resolution.Choice!="ReviewedMerge" ||
            text is null || Encoding.UTF8.GetByteCount(text)>WorkspaceSourceReader.MaximumFileBytes)
            throw new WorkspaceException("OUTPUT_MERGE","Only bounded reviewed source merges or exact generated replacement are supported.");
        var current=sources.Read(w,c.RelativePath);
        if(current.Hash!=c.CurrentHash) throw new WorkspaceException("STALE_OUTPUT","Current output changed; generate again.",409);
        await validator.ValidateAsync(c.RelativePath,text,ct);
        var encoded=reset ? p.GeneratedBytes[c.ChangeId].ToArray() : WorkspaceSourceReader.Encode(text,current);
        _=WorkspaceSourceReader.Decode(encoded);
        if(encoded.Length>WorkspaceSourceReader.MaximumFileBytes) throw new WorkspaceException("SOURCE_SIZE","Reviewed merge exceeds file capacity.");
        var proposed=new Dictionary<string,byte[]>(p.ProposedBytes,StringComparer.Ordinal) { [c.ChangeId]=encoded };
        limits.Validate(proposed.Count,proposed.Values.Sum(b=>(long)b.Length),artifacts:true);
        var changes=p.View.Changes.Select(x=>x.ChangeId==c.ChangeId?x with { Status=reset ? manifests.Read(w).Artifacts.ContainsKey(c.ArtifactId) ? "Conflict" : "Untracked" : "Merge",MergedContent=reset ? null : text }:x).ToList();
        var generated = new Dictionary<string,byte[]>(p.GeneratedBytes,StringComparer.Ordinal);
        var mergedIds = (p.OutputReviewedMergeIds ?? []).ToHashSet(StringComparer.Ordinal);
        if(reset)mergedIds.Remove(c.ChangeId);else mergedIds.Add(c.ChangeId);
        RefreshDescriptor(w,changes,generated,proposed,manifests.Read(w),mergedIds);
        var view=p.View with { PreviewId=Guid.NewGuid().ToString("N"),Changes=changes.ToArray(),Fingerprint=Fingerprint(new { p.View.Fingerprint,changes }) };
        Active(w.WorkspaceId,w.Revision);
        if(sources.Read(w,c.RelativePath).Hash!=c.CurrentHash) throw new WorkspaceException("STALE_OUTPUT","Current output changed during merge review.",409);
        cache.Add(p with { View=view,ProposedBytes=proposed,GeneratedBytes=generated,OutputReviewedMergeIds=mergedIds.Order(StringComparer.Ordinal).ToArray() },p.View.PreviewId);
        return view;
    }

    private static byte[] Exact(RetainedWorkspacePreview p,WorkspaceChange c)
    {
        WorkspacePathValidator.ValidateSourcePath(p.Workspace,c.RelativePath);
        if (!p.GeneratedBytes.TryGetValue(c.ChangeId,out var bytes) || WorkspaceSourceReader.Hash(bytes)!=c.GeneratedHash)
            throw new WorkspaceException("OUTPUT_BYTES","Approved bytes unavailable; generate again.",409);
        return bytes;
    }

    public (byte[] Bytes,string Name) Export(string id,string previewId,string fingerprint,string? fileId,string[]? selected,CancellationToken ct = default)
    {
        var p=Approval(id,previewId,fingerprint);
        if (fileId is not null)
        {
            if (selected is not null) throw new WorkspaceException("OUTPUT_SELECTION","Choose file or ZIP export.");
            var file=p.View.Changes.SingleOrDefault(c=>c.ChangeId==fileId) ?? throw new WorkspaceException("OUTPUT_SELECTION","Unknown file.",404);
            if(file.Operation=="Retire") throw new WorkspaceException("OUTPUT_SELECTION","A retired path is not part of the generated bundle.");
            return (Exact(p,file),Path.GetFileName(file.RelativePath));
        }
        if (selected is not null && (selected.Length==0 || selected.Distinct().Count()!=selected.Length || selected.Any(x=>!p.View.Changes.Any(c=>c.ChangeId==x))))
            throw new WorkspaceException("OUTPUT_SELECTION","Select known output files.");
        var selectedSet=selected?.ToHashSet(StringComparer.Ordinal);
        var groups = p.View.Groups ?? [];
        var pages = selectedSet is null ? null : groups.Where(g => g.ChangeIds.Any(selectedSet.Contains)).SelectMany(g => g.PageIds)
            .Concat(p.View.Changes.Where(c=>selectedSet.Contains(c.ChangeId)).Select(c=>GenerationOnlyBundle.Owner(c.ArtifactId)).OfType<int>()).ToHashSet();
        if (pages is not null && p.View.Changes.SingleOrDefault(c=>c.RelativePath=="GenerationManifest.json") is { } dependencyDescriptor)
        {
            using var document=JsonDocument.Parse(Exact(p,dependencyDescriptor));
            var edges=JsonSerializer.Deserialize<ProjectDependencyEdge[]>(document.RootElement.GetProperty("dependencies").GetRawText(),new JsonSerializerOptions(JsonSerializerDefaults.Web)) ?? [];
            foreach(var vertex in ProjectGenerationDependencies.Closure(edges.Where(e=>e.From.StartsWith("page:",StringComparison.Ordinal)&&e.To.StartsWith("page:",StringComparison.Ordinal)),pages.Select(ProjectGenerationDependencies.Page)))
                if(int.TryParse(vertex.AsSpan(5),out var dependencyPage))pages.Add(dependencyPage);
        }
        bool Include(WorkspaceChange c)
        {
            if (c.Operation == "Retire") return false;
            if (selectedSet is null || FreshWorkspacePolicy.IsOutputBundle(c.RelativePath)) return true;
            if (FreshWorkspacePolicy.IsSql(c.RelativePath)) return selectedSet.Contains(c.ChangeId);
            return GenerationOnlyBundle.Owner(c.ArtifactId) is int owner && pages!.Contains(owner);
        }
        var included = p.View.Changes.Where(Include).ToArray();
        var includedGroups = included.Select(c => c.GroupId).ToHashSet();
        if (p.View.Diagnostics.Any(d => d.Severity == "error" && (d.GroupId is null || includedGroups.Contains(d.GroupId))))
            throw new WorkspaceException("OUTPUT_BLOCKED","Selected export has blocking diagnostics.");
        if (selectedSet is not null && p.View.Changes.Where(c => selectedSet.Contains(c.ChangeId)).Any(c => (c.RequiredChangeIds ?? []).Any(dep => !selectedSet.Contains(dep))))
            throw new WorkspaceException("OUTPUT_SELECTION","Select complete dependency groups for export.");
        var owners = included.ToDictionary(c => c.RelativePath,c => GenerationOnlyBundle.Owner(c.ArtifactId) is int owner ? new[] { owner } : pages?.Order().ToArray() ?? p.OutputPageIds ?? [],StringComparer.Ordinal);
        var templateIds = new Dictionary<string,string>(StringComparer.Ordinal);
        if (p.View.Changes.SingleOrDefault(c => c.RelativePath == "GenerationManifest.json") is { } descriptor)
        {
            using var document = JsonDocument.Parse(Exact(p,descriptor));
            foreach (var entry in document.RootElement.GetProperty("files").EnumerateArray())
                templateIds[entry.GetProperty("relativePath").GetString()!] = entry.GetProperty("templateId").GetString()!;
            templateIds["GenerationManifest.json"] = "GOW03";
        }
        var files = GenerationOnlyBundle.Reindex(included.Select(c => new GeneratedFile(templateIds.GetValueOrDefault(c.RelativePath) ?? c.ArtifactId.Split('.').Last(), c.RelativePath,
            WorkspaceSourceReader.Decode(Exact(p,c)).Text!,FreshWorkspacePolicy.IsSql(c.RelativePath)?null:GenerationOnlyBundle.Owner(c.ArtifactId))).ToArray(),owners).Files;
        // Preserve template identities from the approved descriptor, including optional SQL.
        return (GeneratedProjectZipWriter.CreateApproved(p.Workspace,files.Select(f=>(f.RelativePath,Encoding.UTF8.GetBytes(f.Content))),ct),"SmartOffice-generated.zip");
    }

    public async Task<WorkspaceReceipt> PublishAsync(WorkspaceApplyRequest request,CancellationToken ct)
    {
        var w=Active(request.WorkspaceId);
        if(!paths.OutputPublicationEnabled)throw new WorkspaceException("OUTPUT_PUBLISH_DISABLED","Enable generation-only publication on this local development host before saving output.",403);
        using var lease=await locks.AcquireAsync(w,ct);
        Active(w.WorkspaceId,w.Revision);
        executor.RecoverPending(w);
        var requestHash=Fingerprint(request);
        var prior=journals.Read(w,request.TransactionId);
        if (prior is not null)
        {
            if (prior.Scope==FreshWorkspacePolicy.OutputScope && prior.RequestHash==requestHash && prior.State=="Committed" && prior.Receipt is not null) return prior.Receipt;
            throw new WorkspaceException("TRANSACTION_REPLAY","Transaction is closed or belongs to another request; generate again.",409);
        }
        var p=Approval(request.WorkspaceId,request.PreviewId,request.Fingerprint);
        var latest=await generator.GenerateOutputPreviewAsync(metadata,w,sources,store,p.OutputIntent!,ct,stage:false,useRenderCache:false);
        if (latest.HostFingerprint!=p.View.PlanFingerprint || manifests.Fingerprint(w)!=p.ManifestHash || MembershipHash(w)!=p.DependencyHashes[FreshWorkspacePolicy.OutputMembership])
            throw new WorkspaceException("STALE_OUTPUT","Metadata, templates, current output or ownership changed; generate again.",409);
        if (request.SelectedChangeIds is null || request.Resolutions is null || request.Resolutions.Any(r=>r is null) || request.Resolutions.Select(r=>r.ChangeId).Distinct().Count()!=request.Resolutions.Length)
            throw new WorkspaceException("OUTPUT_SELECTION","Invalid selection or resolutions.");
        var changed=p.View.Changes.Where(c=>c.Status is not ("Unchanged" or "PreserveDeveloperChange")).ToArray();
        var selected=request.SelectedChangeIds.ToHashSet(StringComparer.Ordinal);
        if (selected.Count==0 || selected.Count!=request.SelectedChangeIds.Length || !selected.IsSubsetOf(changed.Select(c=>c.ChangeId)) || request.Resolutions.Any(r=>!selected.Contains(r.ChangeId)) || changed.Where(c=>selected.Contains(c.ChangeId)).Any(c=>(c.RequiredChangeIds??[]).Any(dep=>!selected.Contains(dep))))
            throw new WorkspaceException("OUTPUT_SELECTION","Approve the complete coherent output change group.");
        if (p.View.Diagnostics.Any(d => d.Severity == "error" && (d.GroupId is null || changed.Any(c => selected.Contains(c.ChangeId) && c.GroupId == d.GroupId))))
            throw new WorkspaceException("OUTPUT_BLOCKED", "Selected module has blocking diagnostics.");
        if (changed.Any(c => !selected.Contains(c.ChangeId)))
            throw new WorkspaceException("OUTPUT_SELECTION_PREVIEW", "Review the selected modules to recompose exact descriptors before saving.");
        var choices=request.Resolutions.ToDictionary(r=>r.ChangeId);
        var manifest=manifests.Read(w);
        var retirements=p.View.Changes.Where(c=>c.Operation=="Retire").ToArray();
        var plannedRenames=FreshSectionRename.ResolveOutput(w,sources,manifest,latest.Files,(p.OutputIntent!.RetirePageIds ?? []).ToHashSet(),ct).Retired;
        if(plannedRenames.Length!=retirements.Length || retirements.Any(c=>!plannedRenames.Any(r=>r.ArtifactId==c.ArtifactId && r.RelativePath==c.RelativePath && sources.Read(w,r.RelativePath).Hash==c.CurrentHash)))
            throw new WorkspaceException("STALE_OUTPUT","Section rename prerequisites changed; generate again.",409);
        if(retirements.Length!=0 && request.Resolutions.Any(r=>r.Choice=="UseMerged"))
            throw new WorkspaceException("OUTPUT_MERGE","A section rename requires exact generated replacement files.");
        var artifacts=new Dictionary<string,ManifestArtifact>(manifest.Artifacts,StringComparer.Ordinal);
        var writes=new List<WorkspaceWrite>();
        var pending=new List<byte[]>();
        var created=0;var updated=0;var retiredCount=0;
        foreach(var c in p.View.Changes.OrderBy(c=>c.Operation=="Retire"?0:1))
        {
            ct.ThrowIfCancellationRequested();
            if (sources.Read(w,c.RelativePath).Hash!=c.CurrentHash) throw new WorkspaceException("STALE_OUTPUT","Current output changed; generate again.",409);
            if(!selected.Contains(c.ChangeId)) continue;
            var resolution=choices.GetValueOrDefault(c.ChangeId);
            var choice=resolution?.Choice??"Automatic";
            if (resolution?.MergedContent is not null || choice is not ("Automatic" or "AcceptGenerated" or "UseMerged") || c.Status is ("Untracked" or "Conflict" or "DeletedExternally") && choice!="AcceptGenerated" || c.Status=="Merge" && choice=="Automatic" || choice=="UseMerged" && c.Status!="Merge")
                throw new WorkspaceException("OUTPUT_CONFLICT","Explicit exact generated replacement required for conflicting or unowned files.");
            if(choice=="UseMerged" && !(p.OutputReviewedMergeIds ?? []).Contains(c.ChangeId))
                throw new WorkspaceException("OUTPUT_MERGE","Validate and review merged bytes before saving.");
            if(c.Operation=="Retire")
            {
                if(choice!="AcceptGenerated" || c.Status!="Retire" || !plannedRenames.Any(r=>r.ArtifactId==c.ArtifactId && r.RelativePath==c.RelativePath))
                    throw new WorkspaceException("OUTPUT_RETIREMENT_REVIEW","Explicitly approve each owned artifact retirement and its recomposed descriptors.");
                writes.Add(new(c.RelativePath,null,c.CurrentHash));artifacts.Remove(c.ArtifactId);retiredCount++;continue;
            }
            var generated=Exact(p,c);
            var b=choice=="UseMerged"?p.ProposedBytes[c.ChangeId]:generated;
            if(choice=="UseMerged") await validator.ValidateAsync(c.RelativePath,WorkspaceSourceReader.Decode(b).Text!,ct);
            writes.Add(new(c.RelativePath,b,c.CurrentHash));pending.Add(generated);
            artifacts[c.ArtifactId]=new(c.ArtifactId,c.RelativePath,c.GeneratedHash,WorkspaceSourceReader.Hash(b),"Generated",p.View.PlanFingerprint);
            if(c.CurrentHash is null)created++;else updated++;
        }
        var publishedFiles = p.View.Changes.Where(c => c.Operation != "Retire" && c.RelativePath != "GenerationManifest.json").ToDictionary(c => c.RelativePath,
            c => selected.Contains(c.ChangeId) ? WorkspaceSourceReader.Hash(writes.Single(x => x.RelativePath == c.RelativePath).Content!) : c.CurrentHash ?? throw new WorkspaceException("OUTPUT_DESCRIPTOR_REVIEW","An unpublished artifact is absent."),StringComparer.Ordinal);
        var publicationDescriptor = writes.SingleOrDefault(x => x.RelativePath == "GenerationManifest.json")?.Content ?? sources.Read(w,"GenerationManifest.json").Bytes;
        if (publicationDescriptor is null) throw new WorkspaceException("OUTPUT_DESCRIPTOR_REVIEW","Review the publication descriptor.");
        GenerationOnlyBundle.ValidatePublication(WorkspaceSourceReader.Decode(publicationDescriptor).Text!,publishedFiles);
        void State(string path,byte[] b,string? expected)
        {
            if(b.Length>WorkspaceCapacity.MaximumStateBytes)throw new WorkspaceException("STATE_CAPACITY","Output state too large.");
            if(WorkspaceTransactionExecutor.CurrentHash(paths.State(w,path))!=expected)throw new WorkspaceException("STALE_MANIFEST","Output state changed.",409);
            if(WorkspaceSourceReader.Hash(b)!=expected)writes.Add(new(path,b,expected));
        }
        State(".codegen/manifest.json",JsonSerializer.SerializeToUtf8Bytes(manifest with { Artifacts=artifacts },WorkspaceStore.Json),p.ManifestHash=="absent"?null:p.ManifestHash);
        State(FreshWorkspacePolicy.OutputMembership,JsonSerializer.SerializeToUtf8Bytes(p.OutputPageIds??[],WorkspaceStore.Json),p.DependencyHashes[FreshWorkspacePolicy.OutputMembership]);
        backups.Preflight(w,request.TransactionId,writes);snapshots.ValidatePending(w,pending);
        Active(w.WorkspaceId,w.Revision);
        foreach(var b in pending)snapshots.Write(w,b);
        var journal=backups.Prepare(w,request.TransactionId,requestHash,writes,scope:FreshWorkspacePolicy.OutputScope);
        executor.Apply(w,journal,ct);
        var receipt=new WorkspaceReceipt(request.TransactionId,"Committed",created,updated,p.View.Changes.Count-selected.Count,0,"NotRequested: generated source only; target integration not verified",DateTimeOffset.UtcNow,Retired:retiredCount);
        try
        {
            // Recheck untouched required artifacts before the durable commit. A concurrent
            // developer edit is not part of this journal and must remain untouched.
            foreach(var c in p.View.Changes.Where(c=>!selected.Contains(c.ChangeId)))
                if(sources.Read(w,c.RelativePath).Hash!=c.CurrentHash)
                    throw new WorkspaceException("STALE_OUTPUT","Unselected output changed during publication.",409);
            FreshSectionRename.ValidateOutputReferences(w,sources,plannedRenames,p.View.Changes.Where(c=>c.Operation!="Retire").Select(c=>new ModelPreviewChange("",c.RelativePath,"",c.CurrentContent,c.GeneratedContent,c.CurrentHash,c.GeneratedHash)).ToArray(),ct,
                plannedRenames.ToDictionary(r=>r.RelativePath,r=>WorkspaceSourceReader.Decode(snapshots.Read(w,r.GeneratedHash)).Text!,StringComparer.Ordinal));
            if (p.OutputMetadataFingerprint is not null && (await metadata.ReadProjectAsync(ct)).MetadataFingerprint() != p.OutputMetadataFingerprint)
                throw new WorkspaceException("STALE_METADATA","Metadata changed during publication; output transaction was restored.",409);
            Active(w.WorkspaceId,w.Revision);
            executor.Commit(w,journal,receipt);
        }
        catch { executor.Recover(w,journal); throw; }
        cache.Release(p.View.PreviewId);
        return receipt;
    }
}
