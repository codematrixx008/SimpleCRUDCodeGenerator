# DT-01 — Permanent date/time display rules

## Approved rules
- DT-R01 — Keep UTC instant storage unchanged; never persist localized display values as UTC.
- DT-R02 — Use existing account date, time and timezone preferences for display.
- DT-R03 — Reuse the shared BS formatter for instant conversion; no module-specific duplicate conversion.
- DT-R04 — Simple captions for preference-formatted timestamps: Created At, Modified At, Activated At, Password Changed At, Locked Until, etc. No hardcoded or dynamically appended timezone suffix for these fields. A deliberately raw UTC diagnostic or schedule display must still be explicitly labeled UTC; do not hide its actual semantics. Boolean status labels remain independent.
- DT-R05 — Forms and GridId localized headers use consistent meaning; retain existing translation keys and numeric GridId.ColumnId catalogs, and label-only schema fallbacks. Localized exports use the existing catalog; raw metadata/export mode remains raw.
- DT-R06 — Civil dates and time-only values must not be shifted by timezone conversion.
- DT-R07 — Preserve localDateTime business meaning, explicit meeting timezone and existing validation/payload.
- DT-R08 — No new per-module formatting functions; use existing controls and useBsFormatValue.
- DT-R09 — Preserve database names, SQL storage, API properties, field identity and schema behavior.
- DT-R10 — Obtain owner approval before database metadata edits or other formatting corrections; document new findings, do not silently implement them.

## Usage
Keep LabelKey and field identity stable. Update EN/HI common.json and applicable client schema ColumnHeader/fallback. For GridId use the existing EN/HI grid.json entry (GridId.ColumnId). Do not change DataType, ValueKind, numeric IDs, SQL seed data or raw exports to achieve a caption correction. `Activated` as a Boolean is not `Activated At` as a timestamp. Do not remove `(UTC)` from a raw UTC field unless its value is actually preference formatted and that formatting change was approved. Keep BS formatters and all prior FS/GT/UI-20/UI-21/UI-22 and DN-01 rules intact.

## Verification
Run `node --test tests/dt01-label-formatting.contract.test.cjs` from client with locked dependencies installed, other applicable contracts, production build and mounted comparison under several account preferences. Source evidence does not close runtime checks. See the DT-01 report and approval list. Meeting cross-field business rule remains unchanged and On Hold.
