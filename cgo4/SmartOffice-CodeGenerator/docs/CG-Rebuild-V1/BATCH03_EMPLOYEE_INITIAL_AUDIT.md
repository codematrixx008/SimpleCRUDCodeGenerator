# Batch 03 Employee — preliminary source audit (2026-12-03)

Status: source audit begun; no Employee production generation changes, no native outputs. Skill candidate source exists but SDK unavailable. AR02 is immutable. This is an inventory, not a complete saved snapshot; existing control IDs/layout seeds are authoritative, no missing identities allocated.

## Reference metadata
`database/SeedData/009_ApplicationHierarchy.sql`, `027_AppColumnMetadata.sql`, `005_GridMetadata.sql`, `database/Tables/051_Employee.sql`, `client/src/modules/employee/ids.ts`, `config/employee.schema.ts`, `form/EmployeeDetailForm.tsx`, `model/EmployeeModel.ts`.

TableId 8370, PK 83701, PageId 1000, List 1001 / Grid 1010, Detail 1002, Documents 1003, Notes 1004. Parent tab key 1000 appears in ids.ts; do not treat missing saved parent mapping as known. Existing columns are two 6-of-12 groups (layout 920001/920002); no new production placement IDs.

| SectionId / LayoutID | Section | Actual form field order / behavior |
|---|---|---|
| 100201 / 930001 | Details, left | employeeId presentation on saved record; employeeCode, fullName, email, phone, website, isActive, description, birthDate, age, consentStatus, workStartTime, meetingLocalAt, meetingTimeZoneId; avatar action |
| 100202 / 930002 | Employment, left | statusChoiceId, remoteWorkAllowed, employmentTypeChoiceId, sourceChoiceId, departmentId, managerEmployeeId, genderChoiceId, customLabel, preferredContactMethods |
| 100203 / 930003 | Geography, right | countryId, stateId, cityId; cascade resets and disables |
| 100204 / 930004 | Phone Numbers | Grid 1005; saved employee only; existing popup, hold |
| 100205 / 930005 | Postal Addresses | Grid 1006; EMP owner + saved employee only; existing popup, hold |
| 100206 / 930006 | Numeric Values | largeReferenceNo, approximateMeasurement, salaryAmount, salaryCurrencyId, quantity, growthPercent; dynamic currency |
| 100207 / 930007 | Files | photoFileId/resumeFileId, specialized lifecycle; preserve |
| 100208 / 930008 | Notes | notesHtml; collapsed initially, vertical rich text |
| 100209 / 930009 | Audit and Extra Data | presentation-only externalGuid, recordedAt, createdUtc, modifiedUtc, createdByUserId, modifiedByUserId; extraDataJson |
| 100301 / 930020 | Documents | Grid 1019, separate tab; preserve |
| 100401 / 930021 | Notes | Grid 1020, separate tab; preserve |

## Combined capability inventory — first pass

| Capability / reference file and method (under AR02) | Legacy/current position | Adoption/next source changes / gate |
|---|---|---|
| `EmployeeDetailForm.tsx`, `EmployeeModel.ts:emptyEmployee/employeeToForm`; `EmployeeWriteParser.Parse/Read`: scalar fields, phone/email, bool, rich text | Legacy resolver and current scalar template paths available; specialized empty/validation/default policies differ | Review `FormSchemaMetadata`, R05/R09, B08/B09 against required/email/URL/phone/HTML rules; preserve payload size 250000, field issue codes, defaults. No generic overwrite yet. |
| `preferredContactMethods` 83751, MCB, physical PreferredContactMethodsJson NVARCHAR(100) NOT NULL default N'[]'; parser `Read` accepts only email/phone/sms distinct, max 3; `emptyEmployee` uses [] | Legacy logical-array pattern; Batch02 generic candidate supports this subset, native unverified | Reuse without special generator; explicitly registered physical bound; compare native candidate and authored parse behavior. |
| `consentStatus` 83709 tri-state bool radio, `remoteWorkAllowed` 83750 SWT | Current static radio validation is string/numeric; direct bool/null radio custom UI | Preserve null/false/true distinctly. Inspect legacy FormTsxResolver, FormFieldResolver; approve narrow metadata policy before implementing tri-state. |
| `largeReferenceNo` 83711 BIGINT string, quantity 83712 decimal scale 3, salaryAmount 83713 scale 4, growthPercent 83715 scale 4; `EmployeeWriteParser.Read` | Current exact-number guard D009 rejects; old wire mappings need detailed comparison | Inspect TypeScriptModelResolver and exact-number schema/control; adapt generic metadata & TS/DTO/write tokens with invariant string formats, exact bounds and no JS rounding. Keep salary dynamic formatting and percent interpretation distinct. |
| `birthDate` 83717, `workStartTime` 83718, `meetingLocalAt` 83719, `meetingTimeZoneId` 83720; `EmployeeDetailForm` scopedSchema, parser Read | D034 temporal conversion deferred | Review date/time/local wall-clock versus UTC audit instant; preserve conditional timezone required, strict parser formats. No automatic conversion assumptions. |
| AppChoices and lookup actions: `employee.schema.ts` EMPLOYEE_CHOICE_GROUPS/EMPLOYEE_FIELD_ADAPTERS, `EmployeeDetailForm` cascade; `EmployeeRepository.ValidateReferencesAsync` | Existing legacy option resolver and fresh restricted adapter path; fresh rejects advanced ActionKey, dependency, group id policy | Review action registry and registered membership/security rules, do not infer from SourceKey. Preserve existing lookup/manage actions, cascade reset and source filtering. No relationship designer. |
| `customLabel` 83724 creatable + retain current; `extraDataJson` 83736 JSE, parser Read only object/array | Advanced control settings / JSON validation not equivalent to scalar | Preserve reference; separate explicit contract before adapting form schema and input rules. |
| `EmployeeFilesSection`, `EmployeeFileService`, `EmployeeProfileFileReferenceValidator`, `TR_Employee_ProfileFileVersion` | Authored file lifecycle (photo/resume, version and ownership) | Preserve without rewriting; never model file references as free edit numeric controls. |
| `PhoneNumbersSection`, `PostalAddressesSection`, Documents/Notes tabs | FormLayoutMetadata currently rejects related grid sections | Preserve authored sections; no removal to make preview appear passing. No related-grid/popup generation. |
| `EmployeeHttpRequestReader.Create/Patch`, `EmployeeWriteParser.Parse`, `EmployeeService.SaveCoreAsync`, `EmployeeAccountProvisioning`, `EmployeeSqlChangeMapping`, `EmployeeRepository` | Fresh standard B05/B07 full-write path differs from Employee typed sparse changes, linked account synchronization, notification gate, row lock, rowVersion, references | Preserve existing service/controller/repository and side effects. Actual service transaction includes authorize -> read lock/version -> references -> write -> account sync -> notify -> reread; controller after-commit activation. No automatic generation of these domain operations. |
| `EmployeeDetailForm` audit/AVT, `useEmployeeDetailPage`, `useEmployeeSectionOwner`, preview/search, separate documents/notes pages | Beyond standard List/Detail generation | Preserve specialized authored code and presentation; compare before any candidate integration. |

Next steps: (1) finish detailed legacy source + current token capability register, (2) reconcile every metadata row and SQL field with control placements (including authored-only and audit fields), (3) decide existing-contract generic exact-number, temporal, tri-state, lookup and advanced form settings in batches, (4) native generation/compare only for approved capabilities, (5) consolidated acceptance without rewriting authored domain lifecycle. Employee source is not ready for standard full module generation, and no invented identities or truncated production form have been committed.
