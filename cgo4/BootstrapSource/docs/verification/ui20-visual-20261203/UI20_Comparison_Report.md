# UI-20 — Old vs current comparison and adopted changes

**Scope:** UI-20 Visual Consistency & Approved UI Restoration, not the earlier UI-20 pagination item (GT-15). Source comparison, not pixel-level acceptance.

Management reference: `PTS_Office_Contact_Input_Action_Layout_20261118(1).zip` (790 entries, CRC passed, SHA-256 `3adcf02288a7d347182c3348ae1ccccd752b140cdb3efb87663010e75eb2f9be`). Current parent: `SmartOffice_AR02_20261203_SourceRechecked_OpenBrowserGates_Cumulative.zip` (3,506 entries, CRC passed, SHA-256 `846e2ace50be9e1fbfe33ce16990219a10337bb9a5965cf1de5c258d38a24fa6`). Both separately extracted; original archives untouched. The comparison uses actual old/current `app-theme.tokens.css`, `global.css`, `app-form.css`, page layout, `GcPageColumns` / `BsPageColumns`, `GcSections` / `BsSections`, search CSS/TSX, settings component and reference DetailForms.

| Finding | Area | Old reference | Current parent | Adopted / retained | Source disposition |
|---|---|---|---|---|---|
| UI20-01 | Section horizontal gap | 5px explicit Contact grid | 12px generic default | 5px application Detail-only column-gap; generic 12px and vertical gutter retained | Implemented |
| UI20-02 | Control alignment | Contact-specific asymmetric insets | Shared paired formula | Current field DOM and formula retained; shared ratio/column gap applied | Partial — browser edges open |
| UI20-03 | Default label width | 37% base; 40/38/41 responsive | 30% base; 34/41 responsive | 37% above 1200px; existing 34% and 41% responsive rules unchanged | Implemented |
| UI20-04 | Control width | Remaining space | Remaining space | 63% nominal desktop remainder; 4px label gap still deducted by grid | Implemented |
| UI20-05 | Internal form columns | 50.5/49.5% and 9/10px insets | Equal; 12px paired gap | Equal; 5px paired gap; existing 460px container threshold | Implemented |
| UI20-06 | Control height | 25px | 25px | Retain 25px; actual computed heights unverified | Partial |
| UI20-07 | Row rhythm | 28px minimum | 28px + 3px grid gap | 25px normal minimum + 3px gap = 28px pitch; tall rows grow; explicit size respected | Implemented |
| UI20-08 | Section body padding | 5px 6px 6px | Same | No change | Retained |
| UI20-09 | Heading geometry | 80px desktop | Auto | 80px desktop minimum above 1050px; auto below; no fixed height | Implemented |
| UI20-10 | Page horizontal padding | 14px shared desktop | 14px | No change | Retained |
| UI20-11 | Section header height | 34px minimum | 34px minimum | No change | Retained |
| UI20-12 | Section header gradient | linear-gradient(#f8fbfd, #e1e8eb 80%, #d1dee4) | linear-gradient(#edf5f9, #dde8eb) | Old gradient mapped to current app token | Implemented |
| UI20-13 | Section title typography | 16px / 800 | Same | No change | Retained |
| UI20-14 | Label typography | 12.5px / 600 base | Same | Retain; current responsive font values unchanged | Partial — render open |
| UI20-15 | Input typography | 12.5px / 600 base | Same | Retain; current responsive font values unchanged | Partial — render open |
| UI20-16 | Control border | #d6d6d6 | #d6d6d6 | Retain current focus, invalid, disabled and affix styles | Retained |
| UI20-17 | Navbar gradient | linear-gradient(#58abe1, #348acc 75%, #2685c5) | linear-gradient(#19a3e6, #0297d9) | Old gradient, current semantic token architecture; dark action foreground retained | Implemented |
| UI20-18 | Home icon | White on #5aa6df | Dark on #55b1e6 | White on #5aa6df; dark edge shadow retained for visibility; contrast needs rendered check | Partial |
| UI20-19 | Child tabs | #bbdced | #b4e0f3 | Old strip token | Implemented |
| UI20-20 | Parent tabs | #b4d9f1 | #b3e1f9 | Old active token | Implemented |
| UI20-21 | Title separator | Colon | Employee translations dot, shared heading already colon | Employee en/hi translations colon; shared heading unchanged | Implemented |
| UI20-22 | Heading font | 22–29px responsive | Same | Retain | Retained |
| UI20-23 | Sidebar | #111618 | #121619 | Old token; menu behavior untouched | Implemented |
| UI20-24 | Scroll ownership | Legacy scroll | Improved child panel | Retain; non-List padding 10px 0; actual browser gate open | Partial |
| UI20-25 | Global search | Native select/input; 38px action; responsive 116px module at mobile | BS controls; existing flexible sizes | BS retained; compact 38px action, 13px selector, subtle separator, mobile max 116px, existing focus and popup overflow | Implemented |
| UI20-26 | Toolbar | Legacy positioning | Improved shared toolbar | Retain positioning/actions; actual visual check open | Partial |
| UI20-27 | Page and detail canvas | #f1f1f1 / #eff0f8 | #f0f0f0 / #eff0f9 | Old values on semantic and scoped Detail canvas tokens | Implemented |
| UI20-28 | Responsive | Old responsive handling | Current improved | Retain existing breakpoints/stacking; full acceptance open | Partial |

## Form Layout & Size

The current `AppTopNavBar.tsx` has `SHOW_FORM_LAYOUT_SETTINGS = false` and conditionally renders `AppFormSettingsButton`. The existing wrapper still renders `BsFormSettingsButton`, with `existing`, horizontal and vertical layouts, width options existing/2–6 of 12, sizes existing/XS/SM/MD/LG, validation preference, Reset and Done. The native select/button markup is internal to the existing BS settings component, not a new business-module control; no rewrite authorized. The old/current portable CSS rules for the popup match after Gc/Bs naming normalization (see evidence). Account preferences and storage key normalization are byte-identical to the parent. Popup remains hidden and can be temporarily enabled in a disposable test copy; revert the switch to false before delivery. No account data migration.

## Scope choices / exceptions

- Existing 34% at 761–1200px and 41% at <=760px retained under D02. The new base 37% applies above 1200px. Existing responsive font changes retained; old 40/38% overrides were not copied. Explicit account selection overrides the shared default.
- Existing 1050px narrow-heading breakpoint defines the approved 80px desktop minimum at >=1051px. Header can grow; never fixed height.
- Existing section vertical separator and generic BS page-grid row gap unchanged; only horizontal Detail gutter changes. Detail-only compact rows retain a 3px inter-row gap, rather than removing breathing room around multiline/error content. Existing audit-specific row gap remains.
- Old exact white Home glyph/background can have insufficient unassisted icon contrast. A dark drop-shadow was added without changing the approved white glyph or palette. Current darker other action icons and light hover surface are retained. Rendered contrast and accessibility remain open; if insufficient, obtain owner approval for revised Home treatment (e.g. darker button background or stronger outline). No unrelated palette overrides or global dark-mode feature introduced.
- Current 15 DetailForms keep their markup, field order, sections, module configuration, shared BS library and business/API behavior. Notification Detail grid tabs classified as list layout are excluded from the Detail form gutter. Generic control library and all server/database files are unchanged.
- Actual old/new visual equivalence, browser zoom, responsive/long text, all preferences, and error/toast and GT-16 mounted behavior have not been accepted; current environment cannot run the app. See continuation.
