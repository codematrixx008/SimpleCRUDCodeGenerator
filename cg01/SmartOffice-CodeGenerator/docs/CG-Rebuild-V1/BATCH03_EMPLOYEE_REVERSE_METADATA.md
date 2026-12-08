# Batch 03 Employee reverse metadata checkpoint
Offline extraction from immutable HRMS-AR02. No SQL execution, no generation or production Apply. This inventory is not a committed Designer snapshot.

## Scope
33 standard CRUD candidate fields; 2 authored file references; 7 presentation fields. 40 registered AppColumns, 25 AppColumnProperties rows, 44 physical SQL columns, 34 list grid columns, 18 saved layout rows.

## Form order
| Section | Order | ColumnId | Logical field | Physical column | Control | SQL type | Scope |
|---|---:|---:|---|---|---|---|---|
| 100201 | 1 | 83701 | employeeId | EmployeeId | Authored/presentation | INT | presentation-only |
| 100201 | 2 | 83703 | employeeCode | EmployeeCode | TXT | NVARCHAR(30) | basic-crud |
| 100201 | 3 | 83702 | fullName | FullName | TXT | NVARCHAR(150) | basic-crud |
| 100201 | 4 | 83705 | email | Email | EML | NVARCHAR(254) | basic-crud |
| 100201 | 5 | 83706 | phone | Phone | TEL | NVARCHAR(30) | basic-crud |
| 100201 | 6 | 83707 | website | Website | URL | NVARCHAR(500) | basic-crud |
| 100201 | 7 | 83708 | isActive | IsActive | CHK | BIT | basic-crud |
| 100201 | 8 | 83704 | description | Description | TXA | NVARCHAR(MAX) | basic-crud |
| 100201 | 9 | 83717 | birthDate | BirthDate | DAT | DATE | basic-crud |
| 100201 | 10 | 83710 | age | Age | SPN | INT | basic-crud |
| 100201 | 11 | 83709 | consentStatus | ConsentStatus | RAD | BIT | basic-crud |
| 100201 | 12 | 83718 | workStartTime | WorkStartTime | TIM | TIME(0) | basic-crud |
| 100201 | 13 | 83719 | meetingLocalAt | MeetingLocalAt | DTM | DATETIME2(3) | basic-crud |
| 100201 | 14 | 83720 | meetingTimeZoneId | MeetingTimeZoneId | CMB | INT | basic-crud |
| 100202 | 1 | 83731 | statusChoiceId | StatusChoiceId | CMB | INT | basic-crud |
| 100202 | 2 | 83750 | remoteWorkAllowed | RemoteWorkAllowed | SWT | BIT | basic-crud |
| 100202 | 3 | 83732 | employmentTypeChoiceId | EmploymentTypeChoiceId | CMB | INT | basic-crud |
| 100202 | 4 | 83733 | sourceChoiceId | SourceChoiceId | CMB | INT | basic-crud |
| 100202 | 5 | 83725 | departmentId | DepartmentId | LKP | INT | basic-crud |
| 100202 | 6 | 83726 | managerEmployeeId | ManagerEmployeeId | LKP | INT | basic-crud |
| 100202 | 7 | 83730 | genderChoiceId | GenderChoiceId | CMB | INT | basic-crud |
| 100202 | 8 | 83724 | customLabel | CustomLabel | CMB | NVARCHAR(100) | basic-crud |
| 100202 | 9 | 83751 | preferredContactMethods | PreferredContactMethodsJson | MCB | NVARCHAR(100) | basic-crud |
| 100203 | 1 | 83727 | countryId | CountryId | LKP | INT | basic-crud |
| 100203 | 2 | 83728 | stateId | StateId | LKP | INT | basic-crud |
| 100203 | 3 | 83729 | cityId | CityId | LKP | INT | basic-crud |
| 100206 | 1 | 83711 | largeReferenceNo | LargeReferenceNo | NUM | BIGINT | basic-crud |
| 100206 | 2 | 83716 | approximateMeasurement | ApproximateMeasurement | NUM | FLOAT | basic-crud |
| 100206 | 3 | 83713 | salaryAmount | SalaryAmount | CUR | DECIMAL(19,4) | basic-crud |
| 100206 | 4 | 83714 | salaryCurrencyId | SalaryCurrencyId | CMB | INT | basic-crud |
| 100206 | 5 | 83712 | quantity | Quantity | DEC | DECIMAL(18,3) | basic-crud |
| 100206 | 6 | 83715 | growthPercent | GrowthPercent | PCT | DECIMAL(9,4) | basic-crud |
| 100207 | 1 | 83737 | photoFileId | PhotoFileId | Authored/presentation | INT | authored-file |
| 100207 | 2 | 83738 | resumeFileId | ResumeFileId | Authored/presentation | INT | authored-file |
| 100208 | 1 | 83735 | notesHtml | NotesHtml | RTE | NVARCHAR(MAX) | basic-crud |
| 100209 | 1 | 83723 | externalGuid | ExternalGuid | Authored/presentation | UNIQUEIDENTIFIER | presentation-only |
| 100209 | 2 | 83722 | recordedAt | RecordedAt | Authored/presentation | DATETIMEOFFSET(3) | presentation-only |
| 100209 | 3 | 83721 | createdUtc | CreatedUtc | Authored/presentation | DATETIME2(3) | presentation-only |
| 100209 | 4 | 83734 | modifiedUtc | ModifiedUtc | Authored/presentation | DATETIME2(3) | presentation-only |
| 100209 | 5 | Unregistered | createdByUserId | CreatedByUserId | Authored/presentation | INT | presentation-only |
| 100209 | 6 | Unregistered | modifiedByUserId | ModifiedByUserId | Authored/presentation | INT | presentation-only |
| 100209 | 7 | 83736 | extraDataJson | ExtraDataJson | JSE | NVARCHAR(MAX) | basic-crud |

## Required next steps
1. Convert inventory to the actual Designer snapshot contract; use Designer allocator for missing parent/control layout IDs, not invented production IDs.
2. Preserve authored related grids, files, document/notes tabs and custom business workflows. Do not overwrite existing Employee module.
3. Implement generic control gaps: tri-state bool, exact numeric strings, float, temporal types, choices/lookups/cascade, creatable combobox, rich text and JSON, and standard concurrency. Mandatory SQL constraints remain respected.
4. Generate a disposable basic CRUD candidate after metadata contract checks; validate compilation, list GridId 1010, create/read/update/delete and control binding.

## Validation performed
- All 35 form model fields and defaults matched reconstructed placements.
- All 33 basic CRUD fields have known ColumnIds and physical columns.
- All 42 presentation and editable placements match physical DDL fields.
- Source seeds lack ColumnIds for UserId, RowVersion, CreatedByUserId, ModifiedByUserId; do not allocate by assumption.
- No native generation, SQL save/reload or browser verification executed.
