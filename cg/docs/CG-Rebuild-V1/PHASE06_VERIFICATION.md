# Phase 06 verification — executed vs pending

20 of 23 selected commands passed. One historical source-policy inventory assertion failed (unchanged policy/test), and two native commands were blocked by missing .NET SDK. See exact logs in phase06-checks.txt. The UI mock that previously failed for a missing isHrmsBaseContract helper now passes with the helper mock and updated explanatory text; behavior assertions remain. No actual AR02 Apply, rollback, live database or browser executed; no semantic target build. The new TS selection predicate was strict-compiled and executed; other TypeScript/TSX generation tests include syntax and mock probes, not integrated runtime. Prior AR02 owner tests are historical, not rerun as part of this batch; reference inventory verified again. Native fixture includes exact-byte backup/rollback, injected failure, scope/manifest and local gate assertions, but remains unexecuted. Do not enable test Apply until native/target acceptance succeeds.

| ID | Approved acceptance scenario | Current evidence / status |
|---|---|---|
| T01 | Preview creates no target/state files. | Offline/static or fixture evidence only; native pending |
| T02 | Exact new path New. | Offline/static or fixture evidence only; native pending |
| T03 | Owned unchanged Same. | Native/live acceptance pending |
| T04 | Owned clean update Modified. | Native/live acceptance pending |
| T05 | Untracked existing file requires adoption. | Offline/static or fixture evidence only; native pending |
| T06 | Equal untracked file not adopted. | Offline/static or fixture evidence only; native pending |
| T07 | BaseCopy static file protected. | Offline/static or fixture evidence only; native pending |
| T08 | Explicit pilot conversion on clone. | Native/live acceptance pending |
| T09 | External deletion requires recreation. | Offline/static or fixture evidence only; native pending |
| T10 | Wrong artifact ID/path collision rejected. | Offline/static or fixture evidence only; native pending |
| T11 | Case alias/symlink/escape rejected. | Native/live acceptance pending |
| T12 | SQL01 narrow path allowed, unrelated SQL refused. | Native fresh fixture authored; not run |
| T13 | Metadata revision changed after preview. | Native/live acceptance pending |
| T14 | Metadata content changed despite same revision. | Native/live acceptance pending |
| T15 | Target root or active revision changed. | Offline/static or fixture evidence only; native pending |
| T16 | Host file changed. | Native/live acceptance pending |
| T17 | New colliding host identity appears. | Native/live acceptance pending |
| T18 | Manifest changed. | Offline/static or fixture evidence only; native pending |
| T19 | Template content changed. | Native/live acceptance pending |
| T20 | Preview expired/restarted. | Native/live acceptance pending |
| T21 | Unknown/duplicate selected IDs. | Offline/static or fixture evidence only; native pending |
| T22 | Disjoint merge preserves developer edits. | Existing native capability/fixture reused; fresh acceptance pending |
| T23 | Overlap requires conflict. | Existing native capability/fixture reused; fresh acceptance pending |
| T24 | Developer-only change kept. | Existing native capability/fixture reused; fresh acceptance pending |
| T25 | Reviewed merge new fingerprint. | Existing native capability/fixture reused; fresh acceptance pending |
| T26 | SQL/shared manual merge denied. | Offline/static or fixture evidence only; native pending |
| T27 | BOM/CRLF exact preserved. | Native fresh fixture authored; not run |
| T28 | New module complete closure. | Offline/static or fixture evidence only; native pending |
| T29 | Missing required dependency rejected. | Offline/static or fixture evidence only; native pending |
| T30 | Grid runtime/types pair atomic. | Offline/static or fixture evidence only; native pending |
| T31 | DI and backend group complete. | Offline/static or fixture evidence only; native pending |
| T32 | Blocked B05/B07 generated write stub not applied. | Offline/static or fixture evidence only; native pending |
| T33 | Registration conflict blocks group. | Offline/static or fixture evidence only; native pending |
| T34 | Optional SQL01 copied as file only. | Offline/static or fixture evidence only; native pending |
| T35 | SQL01 missing prerequisite diagnosed. | Offline/static or fixture evidence only; native pending |
| T36 | KeepCurrent cannot bypass required group. | Offline/static or fixture evidence only; native pending |
| T37 | Same transaction retry returns receipt. | Existing native capability/fixture reused; fresh acceptance pending |
| T38 | Different request same ID rejected. | Existing native capability/fixture reused; fresh acceptance pending |
| T39 | Two workspaces isolated. | Existing native capability/fixture reused; fresh acceptance pending |
| T40 | Concurrent apply lock. | Existing native capability/fixture reused; fresh acceptance pending |
| T41 | Capacity failure before writes. | Offline/static or fixture evidence only; native pending |
| T42 | Syntax invalid rejected. | Offline/static or fixture evidence only; native pending |
| T43 | No framework/static unrelated mutation. | Offline/static or fixture evidence only; native pending |
| T44 | Before/after backup exact hash/hierarchy. | Native fresh fixture authored; not run |
| T45 | Inject failure after first file. | Native fresh fixture authored; not run |
| T46 | Cancellation mid-apply. | Existing native capability/fixture reused; fresh acceptance pending |
| T47 | Restart pending recovery. | Existing native capability/fixture reused; fresh acceptance pending |
| T48 | Third-hash edit protected. | Existing native capability/fixture reused; fresh acceptance pending |
| T49 | Corrupt backup detected before restore. | Existing native capability/fixture reused; fresh acceptance pending |
| T50 | Rollback restores exact originals. | Native fresh fixture authored; not run |
| T51 | Rollback removes newly created file only. | Native fresh fixture authored; not run |
| T52 | Rollback conflicts if file changed later. | Existing native capability/fixture reused; fresh acceptance pending |
| T53 | Later unrelated module stays. | Conservative full rollback blocks on later state/source changes; reverse later transaction first; native pending |
| T54 | Manifest ownership restored. | Native fresh fixture authored; not run |
| T55 | No manifest-change transaction handled. | Full rollback does not assume manifest operation; native pending |
| T56 | Rollback replay idempotent. | Existing native capability/fixture reused; fresh acceptance pending |
| T57 | Partial dependency-breaking rollback blocked. | Offline/static or fixture evidence only; native pending |
| T58 | No automatic database rollback. | Offline/static or fixture evidence only; native pending |
| T59 | No retirement from omitted generated file. | Offline/static or fixture evidence only; native pending |
| T60 | Department 23 templates + shared + SQL01 native render. | Offline/static or fixture evidence only; native pending |
| T61 | New standard module real build. | Native/live acceptance pending |
| T62 | Repeated generation after Apply unchanged. | Native/live acceptance pending |
| T63 | R05 move and R09 binding regression. | Offline/static or fixture evidence only; native pending |
| T64 | Grid width changes SQL01 only as applicable. | Offline/static or fixture evidence only; native pending |
| T65 | Actual AR02 SQL/API CRUD and browser. | Native/live acceptance pending |
| T66 | Phase05B SQL reviewed manually on isolated DB. | Native/live acceptance pending |
| T67 | Legacy bootstrap remains exact source-copy. | AR02 1,771-file SHA-256 inventory verified; native bootstrap pending |
