# UI-21 — Application-wide Create/Edit audit

Reviewed 15 primary + 2 embedded module inventory (structure audit) and 23 form TSX files, including standalone DetailForms, embedded CRUD editors and related module registrations. Source-level findings only. Employee is the approved implementation scope; other business workflows are unchanged.

| Module | Actual finding | Decision / next action |
|---|---|---|
| Employee | Same DetailForm with conditional ID, Phone/Address, profile history and six audit values. | Corrected source under UI-21; actual browser open. |
| Department | One shared DetailForm; Code, Name, City, Active static. | Retain. No saved-owner conditional section found. |
| Country | One shared DetailForm; ISO Code, Name, Active static. | Retain. |
| State | Same fields including Country; dependency-driven lookup availability. | Retain existing dependency rules. |
| City | Same fields including State/Country dependencies. | Retain existing cascade rules. |
| Skill | Same fields including application areas. | Retain. |
| Phone | Standalone detail fields shared; embedded PhoneSectionCrudForm conditionally displays edit ID and owner header. | Approval candidate A01: blank read-only ID/header geometry for Add; preserve owner and editor rules. |
| Address | Standalone detail fields shared; embedded AddressSectionCrudForm conditionally displays edit ID and owner header. | Approval candidate A02: blank read-only ID/header geometry for Add; preserve generic entity ownership. |
| Users | UserCreateForm has four writable fields, UserDetailForm has ID, code/name/email, Active, activation and creation time; ReadUser uses separate read-only workflow; related tabs require record. | Approval candidate A03: align visual structure only while retaining independent create/read/security contracts; do not combine workflows without approval. |
| Roles | Create/Edit share RoleDetailForm; Users membership child requires saved record. | Retain membership guard. No conditional main section. |
| App Choice Groups | GroupChoicesHost/right column only if form.id > 0; Group Key intentionally immutable in Edit. | Approval candidate A04: keep Choices grid disabled before group Save; preserve immutable Group Key and actual group CRUD. |
| App Choices | Translation editor appears only when localization feature is enabled and record saved; Group/Choice Code intentionally immutable in Edit. | Approval candidate A05: show unavailable translation section only when feature enabled; retain disabled feature, identity and localization contract. |
| Documents | DocumentSectionCrudForm existing-file preview/download vs new/replacement file input; replacement command and validator conditional. | Approval candidate A06: decide stable display of file/metadata region; do not expose preview/download or change replacement workflow. |
| Notes | NoteSectionCrudForm shared Subject/RichText; title/commit depend on existing record and read/write capability. No Delete operation. | Retain. No extra section visibility or new operation. |
| Application Logs | Read-only Log Detail and Related API Request; no Create. | Not applicable; retain. |
| My Notifications | Read-only Detail, Sent Detail; Compose separate business workflow. | Not applicable; preserve workflow. |
| Notification Management | Read-only Detail/Recipients/Activity; Compose separate. | Not applicable; preserve guards/publishing rules. |

## Approval boundary

A01–A06 are proposed follow-ups, not approved implementations. Request specific owner approval before adjusting those visibility contracts. In particular, do not create missing system-generated fields in unrelated forms, enable localization, broaden membership access, or change document replacement validation. Role and User related tab `requiresRecord` remains unchanged. The audit is not browser evidence. No project-specific data or business rule was changed.
