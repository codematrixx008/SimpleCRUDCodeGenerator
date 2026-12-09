# DN-01 defect resolution

| ID | Finding | Correction | Current status |
|---|---|---|---|
| DN-D01 | ADMIN without linked Employee receives Documents/Notes 403 | Dedicated EMP Documents/Notes local ADMIN role grant, preserving common owner validation and non-ADMIN behavior | Source implemented; native/HTTP/browser pending |
| DN-D02 | Shared profile owner-access probe would inherit new privilege if not separated | New dedicated legacy profile owner-access action and explicit UI hook scope; GridId 1032 retains legacy guard | Source implemented; profile regression pending |
| DN-D03 | Note Delete was listed in plan but no endpoint/repository operation exists | Preserve existing feature scope; no new delete API or UI | Not applicable to DN-01 |
| DN-D04 | First new source assertion omitted SQL alias on existing document owner predicate | Correct assertion to recognize `d.EntityId`; existing SQL/repository unchanged | Retest passed |

The actual error was diagnosed from source, not reproduced against the user's live environment. All actual acceptance remains open; no speculative changes to databases or unrelated modules.
