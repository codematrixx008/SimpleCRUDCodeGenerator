# Application logging rules — LG-01

Authoritative source standard after AC-01. Preserve application identity, existing DB schema, security and AR-01 repository boundaries. Native acceptance is not implied by this document.

| ID | Mandatory rule |
|---|---|
| LOG-R01 | Use existing Services/Logging and IUtilLog; never add parallel persistence frameworks. |
| LOG-R02 | First tracked originating exception class and method survive rethrow; use reliable app stack frames if no tracked origin. |
| LOG-R03 | Failure origin and explicitly selected failure context capture are independent of Debug method tracking. |
| LOG-R04 | One full event for the same ordinary propagated exception chain within an operation; distinct failures remain independent. Explicit boundary logging, not every catch. |
| LOG-R05 | Server-created RequestId, trusted UserId and explicit background BeginOperation scope; never caller-supplied identity. |
| LOG-R06 | Stable singular logical module mapping, not blind plural trimming; preserve existing ApplicationLogs viewer marker. Unmapped modules may be NULL. |
| LOG-R07 | Capture original matched route template before endpoint clearing; recover exception-handler feature metadata when necessary. Do not capture raw path parameters or query values. |
| LOG-R08 | Preserve existing HTTP status mapping. Unexpected failure is Error/High; expected validation is Warning/Medium with no stack. Respect configured minimum level and actual cancellation. |
| LOG-R09 | Keep safe existing client response/Toast contract; internal diagnostics never become user-visible raw SQL errors. |
| LOG-R10 | Database primary, existing retry cooldown and file fallback. |
| LOG-R11 | Logging uses the independent non-enlisted SQL connection, not the business write session. |
| LOG-R12 | Same sanitized event and EventId are passed to primary/fallback. Ambiguous database commit can duplicate across destinations; this is not distributed exactly-once delivery. |
| LOG-R13 | Diagnostic failures never replace the original business exception. Use `throw;`. |
| LOG-R14 | Mask credential fields, known bearer/JWT patterns, emails and sensitive keys; retain safe .NET namespaces and stack frames. Masking is best effort, not a permission to log secrets. |
| LOG-R15 | Never automatically capture request bodies, query values, headers, passwords, tokens, raw connection strings or personal sensitive data. |
| LOG-R16 | Structured safe JSON in OtherInfo. No new SQL columns. |
| LOG-R17 | Explicit variable-length positional values map to Param1, Param2, etc. within current bounds. |
| LOG-R18 | Named `(string, T)` tuples supported; select safe names and values. |
| LOG-R19 | Merge explicitly selected anonymous objects and string-keyed dictionaries; preserve nested collections. |
| LOG-R20 | Preserve JSON number, boolean, null and string types; DateTime follows JSON serializer's ISO representation. |
| LOG-R21 | Case-insensitive duplicate keys receive deterministic `_2`, `_3` suffixes. Technical diagnostics use separate nested failure/explicit context namespaces. |
| LOG-R22 | Track/TrackAsync optional params only logged on enabled MethodEntry. |
| LOG-R23 | SetExitContext optional; captures selected results only when tracking is enabled; no automatic results. |
| LOG-R24 | Failed(exception, params...) captures first explicit failure context only; no automatic MethodEntry parameter reuse. |
| LOG-R25 | Developer selects safe values. Never capture all parameters by reflection or serialize entire request/employee objects. |
| LOG-R26 | Preserve configured text/context limits, depth 8 serializer/6 sanitizer, 40 items/properties and 1024 string chars. Overflow/cycles/getter failures yield valid safe markers. Never serialize DB connections, commands, transactions, readers, write sessions, HTTP objects, streams or cancellation tokens. |
| LOG-R27 | Avoid context serialization when corresponding level/tracking disabled; expensive argument construction still needs an explicit guard because C# evaluates arguments first. |
| LOG-R28 | Preserve existing source call syntax and mandatory severity/exception argument positions; rebuild interface consumers. No binary compatibility claim for changed signatures. |
| LOG-R29 | Generator must reuse these exact contracts and optional safe context selection. No independent generated logging framework. |
| LOG-R30 | Source, test, build, SQL and actual runtime verification are separate gates. Keep reusable single-sheet five-column checklist and living register; no blocked test marked Passed. |

## Persistence and lifetime

`Failed` only captures context and method outcome; it is not a persistence API. Request-scoped exception tracking uses weak references and request identifier; non-HTTP work uses `BeginOperation`. For locally handled exceptions that warrant persistence use existing Error/Critical at the operation boundary. For a wrapper with multiple aggregate children the exception event describes the thrown aggregate; do not invent independent child events. No global "last exception" field. No guaranteed delivery when both sinks fail. Retain existing SQL timeout, retry and retention policy.

## Read-only Application Logs

Keep exactly the approved Log Information and Related API Request sections. Exception text and formatted OtherInfo are read-only BS text areas in Log Information. Do not expose them to ordinary unapproved users, introduce separate tabs, or add a new UI control library. Historical redacted database values cannot be reconstructed; LG-01 applies to newly emitted events.

See `docs/logging/APPLICATION_LOGGING_DEVELOPER_GUIDE.md` and `docs/verification/lg01-20261202/LG01_IMPLEMENTATION_REPORT.md`.
