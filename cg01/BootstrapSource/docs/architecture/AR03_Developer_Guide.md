# AR-03 — Permanent TSX-first layout and identity rules (2026-12-04)

AR-03 is the approved Option D. These rules supersede prior implementation-specific field selectors and metadata-map requirements, not visual, security, validation or navigation contracts.

- AR03-R01: TSX owns runtime visual layout.
- AR03-R02: Prefer grouped BsPageColumns/BsPageColumn within authored sections; no duplicate visual registry.
- AR03-R03: Multiple controls can live inside a column. Explicit row bands are allowed for established row-major focus and full-width ordering (Employee Details, Employment, Numerics).
- AR03-R04: No field-name-specific CSS for ordinary placement. Existing non-placement styles may remain.
- AR03-R05: Do not restore the removed React applicationMetadata.ts/json, getSectionMetadata or layout map.
- AR03-R06: Retain module/tab registry identities and direct appSectionId; keep readable sectionId, fieldName and GridId unchanged. IDs are resource identity inputs, not final permission IDs or grants.
- AR03-R07: SQL AppPages, AppTabs, AppSections, AppLayoutMappings and all other tables remain authoritative for existing metadata/Code Generator; no schema or seed changes.
- AR03-R08: Visual movement does not change permission resource identity; distinguish page/tab/section/grid namespaces.
- AR03-R09: Shared BS layout provides responsive geometry, gaps and labels; opt in to container responsiveness inside narrow sections, not global viewport changes.
- AR03-R10: Preserve behavior, control binding, validation, security, data scope, GR-02/GR-03, UI-22R, DT-01, scroll and prior acceptance contracts.
- AR03-R11: Identity-ready only. PM-01 V1 remains separately locked; no permission enforcement, grants, provider, cache, new catalog, API, or DB changes here. Field authorization deferred under PM-01 V1.
- AR03-R12: Migrate all consumers and verify SQL/TSX identity parity before removing files. Use deletion-aware patches.

## Authoring pattern

```tsx
<BsSectionForm sectionId="employee-details" appSectionId={100201} title={t('EmployeeDetails', 'Employee Details')} defaultOpen collapsible keepMounted>
    <BsPageColumns layout="grid" responsive="container" pairedLabels>
        <BsPageColumn span={6}>
            <BsInputControl fieldName="employeeId" />
            <BsInputControl fieldName="email" />
        </BsPageColumn>
        <BsPageColumn span={6}>
            <BsInputControl fieldName="employeeCode" />
            <BsInputControl fieldName="phone" />
        </BsPageColumn>
        <BsPageColumn span={12}>
            <BsInputControl fieldName="fullName" />
        </BsPageColumn>
    </BsPageColumns>
</BsSectionForm>
```

Illustration of grouping, not the actual Employee layout or its controls. The actual Employee form keeps row-major focus and Name/Description/Preferred Contact Methods full width. Preserve exact existing control types/props. Ordinary single-column sections use a single full-width column; compact full-width groups use `pairedLabel` where needed. `responsive="container"` opts into 460px available width stacking. Existing viewport `xl={6}` outer columns still split at 1200px. `pairedLabels` provides mixed-group label budget; `pairedLabel` explicitly requests it for a group. Shared CSS uses account label settings and existing tokens. No per-field CSS placement, artificial tabIndex, duplicate scroll owner, or fixed theme values. Legacy optional public BS metadata props retained for compatibility; SmartOffice no longer passes them. Complex editors/compose/uploads remain existing intentional layouts.

## Regression and generator contract
Run existing module, control, SQL and `node scripts/check-ar03-resource-identities.mjs` audits from repository root; the identity test derives expected identities from original SQL seeds, not a client runtime replica. Build/test with restored locked dependencies. Run `python client/tests/ar03-layout.browser.py --help` for the isolated browser test. Consult the activity/gate registers for mounted acceptance. Generator reads SQL metadata and emits direct IDs and TSX columns at development time; never emits retired runtime JSON or lookup helpers. External generator implementation remains outside this source archive.
