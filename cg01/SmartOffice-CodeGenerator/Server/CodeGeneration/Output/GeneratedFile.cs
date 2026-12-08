namespace CodeGenerator.Api.CodeGeneration.Output;

public sealed record GeneratedFile(string TemplateId, string RelativePath, string Content, int? OwnerDesignPageId = null);
public sealed record GenerationResult(int PageId, string Revision, string OutputDirectory, string[] RelativePaths, string[] ReviewNotes);

public sealed record RegistrationDecision(string RelativePath, string Status, string Message, string[] Dependencies);
public sealed record SharedRegistrationResult(GeneratedFile[] Files, RegistrationDecision[] Decisions, IReadOnlyDictionary<string, string?> HostHashes);
