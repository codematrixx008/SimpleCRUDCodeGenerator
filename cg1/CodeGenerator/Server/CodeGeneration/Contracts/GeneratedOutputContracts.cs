namespace CodeGenerator.Api.CodeGeneration.Contracts;

// Read projection of the immutable manifest. Ownership remains renderer provenance;
// do not deserialize it into the private constructor of RegisteredArtifactOwnership.
public sealed record GeneratedArtifactInfo(string TemplateId, string RelativePath, string Sha256, int Bytes);
public sealed record GenerationRunInfo(int PageId, string Revision, string ModuleKey, string OutputDirectory,
    int GeneratedFileCount, GeneratedArtifactInfo[] Artifacts, string[] ReviewNotes, string[] ReviewCodes, string ValidationStatus, string Scope = "Page", int[]? DesignPageIds = null)
{
    public string RunId => OutputDirectory.Split('/')[1];
}
public sealed record GeneratedFileNode(string Name, string RelativePath, bool IsDirectory, int? Bytes, GeneratedFileNode[] Children);
public sealed record GeneratedFileContent(string RelativePath, string Content, string Language, int Bytes);
