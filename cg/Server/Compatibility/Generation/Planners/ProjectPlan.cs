using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Output.Models;

namespace CodeGenerator.Api.Generation.Planners;

public sealed record PlannedArtifact(ArtifactDescriptor Artifact, string Action,
    IReadOnlyList<SymbolReference> RequiredSymbols, IReadOnlyList<ResolvedImport> Imports, IReadOnlyList<string>? BaselineConsumers = null, IReadOnlyList<string>? FileDependencies = null);
public sealed record RelocationImportReview(string ArtifactId, string ConsumerPath, string SourceHash,
    string OriginalSpecifier, string ProposedSpecifier, string Kind, string Action);
public sealed record ProjectPlan(string Fingerprint, IReadOnlyList<PlannedArtifact> Artifacts,
    IReadOnlyList<SymbolDescriptor> Symbols, IReadOnlyList<GenerationDiagnostic> Diagnostics,
    IReadOnlyList<RelocationImportReview>? RelocationImports = null);
