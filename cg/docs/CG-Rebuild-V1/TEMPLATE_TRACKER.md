# Initial standard CRUD template tracker

Status reflects fresh source only. 23 of 23 source implementations (100%); 0 of 23 verified by native render. No complete module yet.

| ID | Template | Priority | State |
|---|---|---|---|
| R01 | Ids.sbn | P1 | Source implemented; native verification pending |
| R02 | Module.sbn | P2 | Source implemented; native verification pending |
| R03 | Model.sbn | P1 | Source implemented; native verification pending |
| R04 | FormSchema.sbn | P1 | Source implemented; native verification pending |
| R05 | DetailForm.sbn | P3 | Source implemented; native/browser verification pending |
| R06 | ListPage.sbn | P2 | Source implemented; native verification pending |
| R07 | DetailPage.sbn | P2 | Source implemented; R09 revision adapter integrated; native pending |
| R08 | ListHook.sbn | P2 | Source implemented; native verification pending |
| R09 | DetailHook.sbn | P3 | Source implemented; mock adapter checks passed; native and real session acceptance pending |
| R10 | Api.sbn | P1 | Source implemented; native verification pending |
| R11 | Provider.sbn | P1 | Source implemented; native verification pending |
| R12 | Queries.sbn | P2 | Source implemented; native verification pending |
| R13 | Route.sbn | P1 | Source implemented; native verification pending |
| R14 | Service.sbn | P1 | Source implemented; native verification pending |
| B01 | Controller.sbn | P2 | AR02 service-only controller source; native pending |
| B02 | Models.sbn | P1 | Source implemented; native verification pending |
| B03 | Requests.sbn | P1 | Source implemented; native verification pending |
| B04 | RepositoryInterface.sbn | P1 | Source implemented; native verification pending |
| B05 | Repository.sbn | P2 | AR02 source implemented; metadata readiness / native acceptance pending |
| B06 | ServiceInterface.sbn | P1 | Source implemented; native verification pending |
| B07 | Service.sbn | P2 | AR02 source implemented; native acceptance pending |
| B08 | WriteRules.sbn | P3 | Source implemented; native acceptance pending |
| B09 | RequestReader.sbn | P3 | Source implemented; native acceptance pending |

B02/R03 updated for full write-value model vs presence-aware PATCH command and explicit registered RowVersion. R04 supports a narrow existing BS Controls schema, with per-field review notes for unsupported properties. R12 now supplied; full runtime validation pending. No complete CRUD module, no apply. Phase 03 partial: R02/R06/R07/R08/R12/B01 implemented. B05/B07 ON HOLD pending user-supplied updated real project. R05/R09/B08/B09 remain planned.

Phase 04 R05: App-only saved layout → independent page/section geometry → BS wrappers and generic scoped CSS. R09/B08/B09 still planned; B05/B07 hold. R05 runtime acceptance not claimed.

Phase 04 R09: 19/23 source templates (React 14/14; .NET 5/9). B05/B07 on hold, B08/B09 pending. R09 uses R05 section membership, supported schema eligibility, sparse payload projection, existing session framework and conditional captured RowVersion. Read-only preview only; no runtime-complete claim.

Phase 04 B08/B09 (latest): 21/23 source templates (React 14/14, .NET 7/9); B05/B07 remain held. No other individual standard CRUD template pending. Native and production integration pending. See PHASE04_B08_B09_LEGACY_AUDIT_AND_PLAN.md and PHASE04_B08_B09_VERIFICATION.md.

## Phase 05A checkpoint
Still 21/23 (14 React, 7 backend). R02/R06/R12 now reference the central GridId catalog. Shared registration candidates are not additional individual templates. New DI and repository audit blocked until B05/B07 and updated target contract review. Native/runtime acceptance outstanding.

## AR02 latest checkpoint
All 23 individual sources (14 React, 9 backend). B05/B07 source hold released following supplied AR02. B01/B04/B06 aligned. Existing target registrations preserved; new DI candidates gated. No native completion or production Apply claim.

## Phase 05B metadata artifact
SQL01: committed standard page / grid snapshot review SQL, outside 23 individual CRUD template count. Source implemented; static and UI tree checks; native renderer/SQL acceptance pending. No physical DDL or auto-deployment.
