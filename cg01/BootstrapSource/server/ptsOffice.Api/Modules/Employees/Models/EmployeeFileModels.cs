namespace ptsOffice.Api.Modules.Employees;

/// <summary>Internal, explicitly projected file asset metadata; never serialized directly.</summary>
public sealed record EmployeeFileAsset(int Id, string StorageKey, string OriginalName, string MimeType, long ByteLength);

/// <summary>Trusted staged file metadata for persistence, independent of multipart transport.</summary>
public sealed record EmployeeFileRegistration(
    string StorageKey,
    string OriginalName,
    string MimeType,
    long ByteLength,
    byte[] Sha256);
