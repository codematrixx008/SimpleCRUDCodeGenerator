using System.Security.Claims;

namespace ptsOffice.Api.Infrastructure.RelatedRecords;

/// <summary>Optional business-specific policy; unconfigured owner types have no implicit access.</summary>
public interface IEntityOwnerAccessPolicy
{
    string EntityTypeCode { get; }
    bool IsCanonicalKey(string entityId);
    (bool CanRead, bool CanWrite) Access(ClaimsPrincipal user, string entityId);

    // Explicit Documents/Notes use case. Other owner types retain their existing policy.
    (bool CanRead, bool CanWrite) AccessDocumentsNotes(ClaimsPrincipal user, string entityId) =>
        Access(user, entityId);
}
