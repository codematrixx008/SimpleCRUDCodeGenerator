# DN-01 — Employee Documents & Notes owner access (approved 3 December 2026)

## Permanent rules

1. Only an authenticated local account with the actual assigned `ADMIN` role code receives full Employee Documents/Notes read/write. Use `AccountRoleClaims.GetLocalUserId()` and `HasRoleCode(AccountRoleClaims.AdministratorCode)`; never infer privilege from UserCode, UserId, an employee link, a frontend flag, or an external identity. `AuthSession.TryRead` remains mandatory at the shared HTTP guard; session validation and refreshed roles remain unchanged.
2. Scope is Employee (`EMP`) Documents and Notes only: owner-access capability, document read/create/patch/replace/content, batch upload, document lifecycle and retained content; Note read/create/patch; GridIds 1019, 1020, 1030, 1031 including their supported query/distinct/export paths. Existing unsupported export formats/grids stay unsupported. Do not invent Note Delete (there is no existing Note Delete endpoint or repository operation).
3. For ADMIN in this scope, explicit Employee grants and `DocumentsNotes:AllowOwnEdit` cannot remove the approved full access. For every other user keep the exact prior `EmployeeOwnerAccessPolicy.Access` grant precedence and own-claim behavior. Read must be allowed even for write. `AccessDocumentsNotes` is a separate policy entry point; its interface default delegates to existing `Access`, so installed other types and generic `RelatedOwners:Grants` fallback receive no new privilege.
4. Keep `EntityOwnerAccess.Require` as the legacy owner path and `RequireDocumentsNotes` as the dedicated scope. Both share `RequireCore`: authenticate, resolve registered type, validate canonical key, enforce permission, require real owner existence, return `EntityOwner`. Never return an owner from the role policy alone. No client-supplied scope grants authority. Preserve request correlation/method logging.
5. Do not bypass canonical positive integer Employee keys, type registration, exact composite owner identity `(EntityTypeId, EntityId)`, `RequireExists`, rowVersion, repository record-to-owner predicates, transaction-level `VerifyOwner`, MasterDataWrite locks or staged-file compensation. ADMIN must still get the existing not-found/validation response for invalid or mismatched context. Preserve all security rules for related modules.
6. GridId 1032 uses legacy `Require`, not `RequireDocumentsNotes`. Existing `EmployeeFileVersionsSection` previously reused the same Documents owner-access UI probe; it now calls the dedicated `/employee-files/owner-access` endpoint via `useEmployeeSectionOwner('profile')` to preserve original access/capability and hidden-section behavior. That action checks Employee type, authenticated owner and legacy policy; no changes to profile-file read/upload/download/restore or data. Documents/Notes retain their existing `/documents/owner-access` endpoint and default hook scope. Bind async state to owner and scope; keep abort and stale-result protections.
7. GridId 1006 remains `RequireAddress`, 1004 directory check unchanged. Phone/direct employee CRUD, settings, other owner types, role configuration, DI, services/repositories, SQL, assets, current UI-20 styling and Pending Hold remain unchanged. No broad permission architecture or production data changes.
8. Security changes require actual .NET compile, native policy tests, disposable SQL/API regression and mounted ADMIN/non-ADMIN UI checks before acceptance. Source contracts are not runtime proof. Preserve historical AR-02/UI-20 evidence separately; reopen affected current revision gates.

## Source use

```csharp
// Documents / Notes HTTP boundary only.
var owner = await access.RequireDocumentsNotes(User, entityTypeId, entityId, true, ct);
// Profile versions and other legacy owner paths.
var legacyOwner = await access.Require(User, entityTypeId, entityId, false, ct);
```

See `docs/verification/dn01-20261203/DN01_Development_Continuation.md` for the disposable fixture and exact test instructions. No database migration is required for DN-01.
