namespace CodeGenerator.Api.CodeGeneration.Output;

public sealed record GeneratedFile(string TemplateId, string RelativePath, string Content, int? OwnerDesignPageId = null);
public sealed record GenerationResult(int PageId, string Revision, string OutputDirectory, string[] RelativePaths, string[] ReviewNotes);
