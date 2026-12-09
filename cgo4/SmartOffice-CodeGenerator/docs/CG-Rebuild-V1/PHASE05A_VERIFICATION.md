# Phase 05A verification

No .NET SDK in environment. All new C# composer and integration tests are authored but unexecuted. No live SQL, HTTP, React/browser, DI startup, target Apply or real metadata generation was performed. Source changes must pass native acceptance before being used for actual project application.

Executed checks: see `phase05a-checks.txt`. Existing selected offline tests and independent candidate JavaScript/TypeScript oracle pass; actual C# composer has not executed. The first static audit failed because it asserted the former count of 17 C# generation files; the new file count is 18, updated guard and rerun passed. Existing historic failure reports remain open; not rerun or claimed fixed here.

## 45 scenario acceptance matrix
| Scenario | Evidence / outstanding work |
|---|---|
| REG-T01: Existing Department menu import/item already matches; no extra entries | Offline reference/oracle or related regression; Native assertion authored, not run |
| REG-T02: Existing Department GridId 1011 paired catalog reuse | Offline reference/oracle or related regression; Native assertion authored, not run |
| REG-T03: Existing Department scoped DI unchanged; review B03/B08/B09 compatibility | Offline reference/oracle or related regression; Native assertion authored, not run |
| REG-T04: Unowned existing directory preview allowed, no ownership adoption | Source review only; Native assertion authored, not run |
| REG-T05: New synthetic module produces one import/item candidate with distinct IDs | Offline reference/oracle or related regression; Native assertion authored, not run |
| REG-T06: Second synthetic module does not erase first (simulate approved prior ownership in disposable fixture) | Offline reference/oracle or related regression; Native assertion authored, not run |
| REG-T07: Repeated identical preview deterministic bytes/status | Native assertion authored, not run |
| REG-T08: Layout-only R05 geometry change leaves shared registrations unchanged | Source review only |
| REG-T09: Control move R05/R09 consistency and shared unchanged | Source review only |
| REG-T10: Page title change only approved menu/label impacts | Source review only; Further acceptance/dependency review needed |
| REG-T11: Menu visibility does not uninstall module/routes | Offline reference/oracle or related regression; Native assertion authored, not run |
| REG-T12: Menu sort preserves existing ordering; no forced prepend | Source review only; Further acceptance/dependency review needed |
| REG-T13: Missing menu file yields blocked diagnostic | Source review only |
| REG-T14: Duplicate/missing anchor blocks patch | Native assertion authored, not run |
| REG-T15: Malformed/duplicate region markers block | Native assertion authored, not run |
| REG-T16: Edited owned region blocks, unrelated edits preserved | Source review only; Further acceptance/dependency review needed |
| REG-T17: Authored same semantic registration no-op | Source review only; Native assertion authored, not run |
| REG-T18: Authored conflicting key/import/ID blocks | Source review only; Native assertion authored, not run |
| REG-T19: Duplicate parent/list/detail IDs and 100-ID block check | Source review only; Native assertion authored, not run |
| REG-T20: Route/context/component/endpoint/API identity collisions | Source review only; Further acceptance/dependency review needed |
| REG-T21: Duplicate GridId or grid key blocks | Offline reference/oracle or related regression; Native assertion authored, not run |
| REG-T22: Runtime/type grid pair mismatch blocks | Offline reference/oracle or related regression; Native assertion authored, not run |
| REG-T23: Grid pair both proposed and dependencies coupled | Offline reference/oracle or related regression; Native assertion authored, not run |
| REG-T24: R02/R06/R12 grid constant and cache invalidation alignment | Offline reference/oracle or related regression |
| REG-T25: Lazy List/Detail and deep link via appRouteRegistry | Source review only |
| REG-T26: AppApi injected endpoints, no extra store setup | Source review only |
| REG-T27: DI held for missing B05/B07; no active new registrations | Offline reference/oracle or related regression; Native assertion authored, not run |
| REG-T28: Existing Program.cs auth/fallback unchanged | Offline reference/oracle or related regression; Native assertion authored, not run |
| REG-T29: Existing en/hi keys preserved, unknown translation diagnostic | Source review only; Further acceptance/dependency review needed |
| REG-T30: Malformed JSON / duplicate keys block | Source review only |
| REG-T31: Module audit retains 15 reference identities and additive checks | Source review only |
| REG-T32: Repository smoke retains reference identities; held gate | Further acceptance/dependency review needed |
| REG-T33: Existing popup lookup/manage registrations untouched | Source review only |
| REG-T34: Grid Export capability not auto-granted | Source review only; Further acceptance/dependency review needed |
| REG-T35: OpenAPI unsupported mapping flagged | Source review only; Further acceptance/dependency review needed |
| REG-T36: SQL files unchanged / no execution | Source review only |
| REG-T37: Path traversal/symlink/duplicate paths rejected | Source review only; Further acceptance/dependency review needed |
| REG-T38: Changed target after read invalidates preview | Source review only; Further acceptance/dependency review needed |
| REG-T39: Workspace or metadata revision drift rejected | Source review only; Further acceptance/dependency review needed |
| REG-T40: No target bytes changed after preview | Native assertion authored, not run |
| REG-T41: No remove on partial generation | Source review only; Native assertion authored, not run |
| REG-T42: Existing 21-file tree and R05/R09/B08/B09 regression | Offline reference/oracle or related regression |
| REG-T43: Native .NET/Scriban composer execution | Not executed; .NET SDK absent |
| REG-T44: Real React build/router tests and .NET DI startup (after holds) | Further acceptance/dependency review needed |
| REG-T45: Live DB CRUD and Phase06 atomic apply/rollback (later) | Further acceptance/dependency review needed |

## Native next step
`dotnet run --project tests/CodeGenerator.Rebuild.Phase01 -- --fixture Server`
Use actual selected target and isolated database for live preview and revised baseline re-audit.
