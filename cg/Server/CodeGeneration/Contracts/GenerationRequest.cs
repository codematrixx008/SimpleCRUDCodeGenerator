namespace CodeGenerator.Api.Models.Generation;

public sealed record GenerationRequest(int PageId, int ChildTabId, string ExpectedRevision);
