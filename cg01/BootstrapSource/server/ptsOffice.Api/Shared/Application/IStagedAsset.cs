namespace ptsOffice.Api.Shared.Application;

/// <summary>Trusted, already-staged upload metadata. The HTTP boundary retains the
/// async file lease; persistence uses only these provider-neutral properties.</summary>
public interface IStagedAsset
{
    string StorageKey { get; }
    string OriginalName { get; }
    string MimeType { get; }
    long ByteLength { get; }
    byte[] Sha256 { get; }
}

/// <summary>Answers whether a retained file is available without exposing a physical path
/// to an application service. File ownership and authorization remain database checks.</summary>
public interface IFileAssetAvailability
{
    bool Exists(string storageKey);
}
