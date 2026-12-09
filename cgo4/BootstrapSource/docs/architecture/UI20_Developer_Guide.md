# UI-20 — Permanent application visual consistency developer guide

Owner-approved 3 December 2026. This is the UI-20 visual task; GT-15 pagination remains independent. The older management-approved PTS Office is the visual reference, not a source replacement. Use current architecture and my-bs-controls. All data, seed, SQL, metadata, authorization, services, business logic and held work require separate authorization for changes.

## Locked rules

| Rule | Contract |
|---|---|
| UI20-R01 | Detail horizontal section gutter 5px (only application Detail panel); generic BS layout default 12px and vertical gap retained. |
| UI20-R02 | Retain responsive equal columns and module spans; Employee outer XL >=1200px and paired fields at section >=460px. Do not relocate any fields/sections. |
| UI20-R03 | Internal paired-form column gap 5px; use `--app-form-paired-column-gap` through `--app-paired-column-gap`. |
| UI20-R04 | Default desktop label ratio .37 above 1200px; retain existing responsive .34 at 761–1200 and .41 at <=760; label gap 4px; right-aligned horizontal labels. |
| UI20-R05 | Preserve FS-16: full-width paired label equals `(available row width - actual gap) × effective ratio / 2`; control alone spans. Explicit 2/12–6/12 widths override default. |
| UI20-R06 | Compact default control 25px; normal row pitch 28px (25px minimum + 3px gap). Auto growth for multi-line, error text, rich text and multiple values. XS/SM/MD/LG remain opt-in and use existing 25/28/33/39px row budgets. Vertical layout and modal/search sizing remain independent. |
| UI20-R07 | Desktop heading minimum 80px at >=1051px; auto below and print, nested/long content may grow. Header/toolbar outside content scroller; preserve NAV-R08, NAV-R12. |
| UI20-R08 | Preserve 14px desktop inline padding, 34px section header minimum, 5px 6px 6px section body padding, 10px 0 non-List child padding once. List panel has no added scroll; active Detail owns one vertical scroll. |
| UI20-R09 | Use current semantic palette tokens. Restore reference navbar #58abe1 → #348acc 75% → #2685c5, sidebar #111618, active parent #b4d9f1, child #bbdced, background #f1f1f1, detail #eff0f8, section #f8fbfd → #e1e8eb 80% → #d1dee4. Home white on #5aa6df; preserve contrast/focus and verify visually. Keep other current action foreground/focus behavior. |
| UI20-R10 | Visible module record titles use ` : ` in shared headings and Employee en/hi translations. Browser tab breadcrumb separators and unrelated notification/search text are unchanged. |
| UI20-R11 | Global Search uses existing BS Dropdown/Input/Button, no legacy native replacements. 38px search/clear segments, compact reference proportions and separator; preserve overflow, anchor positioning, keyboard, 0/1/many and stale-result contracts. |
| UI20-R12 | `SHOW_FORM_LAYOUT_SETTINGS = false` in AppTopNavBar.tsx. Preserve component, developer switch, all settings, account-scoped browser persistence and Reset/Done. Hidden is not removed. Do not change stored user preferences. Temporarily enable only on isolated test copy; revert after verification. |

## File ownership

`client/src/app/styles/app-theme.tokens.css` holds values. `app-page-layout.css` holds shared page geometry and Detail-only gutter. `AppWorkspace.tsx` marks registered non-grid Detail panels with `app-detail-content`; do not add new wrappers or scroll owners. `app-form.css` scopes row pitch and shared paired-label math. `app-control-bridge.css` applies existing BS token hooks and Home glyph edge. `AppTopNavSearch.css` handles only TopNav visual proportions. All 15 DetailForms inherit the changes. Preserve `my-bs-controls` as generic reusable components; no copied Contact layout/logic. Verify existing keyboard, validation, notification, search and read-only diagnostic flows. The old `NAV-R11` no-80px geometry is explicitly superseded by the approved desktop-minimum rule only.

## Verification

From root run `node scripts/check-module-structure.mjs`, `node scripts/check-application-controls.mjs`, `node scripts/check-database-manifest.mjs`. From client run locked `npm ci`, `npm run typecheck`, `npm run build:library`, `npm run build` and relevant source tests including `ui20-visual-layout.contract.test.cjs`, UI13/14/18/19, theme-presentation, form/account preferences, Phase5, custom search, AR-01/02, AC-01, LG-01, NT-01, GT-16. Run the actual mounted-browser checklist using `UI20_Development_Continuation.md`. Source tests are not browser acceptance. Do not mark unexecuted tests Passed.
