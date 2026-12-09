# UI-21B — Application-wide comparison

Exact UI-21 parent: 3584 entries; CRC and SHA matched. Six approved findings reviewed and corrected.

| Module | Parent source | UI-21B source |
|---|---|---|
| Phone | Conditional heading ID | Read-only field in both loaded modes |
| Postal Address | Conditional heading ID and owner | Read-only field and stable header |
| Users | Create omits system fields; Detail read-only | Same field order; separate schemas/workflows |
| App Choice Groups | Right column hidden if no ID | Same column, metadata-only GridId 1007 until valid loaded owner |
| App Choices | Feature and saved ID combined as visibility | Feature decides visibility, persisted owner decides availability |
| Documents | Current file and upload conditionally absent | Stable regions, actual authorized preview and existing bound upload paths |

No other module corrections attempted in this stage. Employee UI-21, all BS library/shared framework source, server/database and lockfiles byte-identical. User Detail source and write schemas untouched. Existing loading/error UI retained; no forced equal pixel heights for long values, preview or validation. Browser measurements and network observation remain open.
