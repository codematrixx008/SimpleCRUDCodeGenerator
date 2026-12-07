namespace CodeGenerator.Api.Models.Generation;

/// <summary>A committed layout scope, not a synthetic form or child-tab identity.</summary>
public sealed record DesignGenerationRequest(int PageId, int LayoutId, string ExpectedRevision, bool RelatedSection = false);
