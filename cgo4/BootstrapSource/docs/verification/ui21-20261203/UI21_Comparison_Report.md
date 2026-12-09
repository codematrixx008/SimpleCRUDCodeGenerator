# UI-21 — Employee Create vs Edit comparison

| Field/section | DN-01 Create | UI-21 Create | Saved Edit |
|---|---|---|---|
| Employee ID | Hidden | Empty ROV; presentation-only | Original populated ROV |
| Employee Details / Employment | Present; ID omission shifts placement | Same approved row order | Same |
| Geography | Present | Unchanged | Unchanged |
| Phone Numbers 1005 | Hidden | Shared metadata-only disabled grid | Existing owner editor |
| Postal Addresses 1006 | Hidden | Shared metadata-only disabled grid | Existing owner editor |
| Numeric Values | Shifted by absent sections | Same section ordering | Same |
| Photo / Resume | Available as permitted | Existing upload paths unchanged | Same |
| Profile File Versions 1032 | Hidden | Collapsed by default, disabled shell | Existing DN-01 profile policy, hidden when owner not authorized |
| Employee Notes rich text | Present | Same | Same |
| Six audit values | Hidden | Blank read-only presentation | Existing formatted audit values |
| Extra Data JSON | Present | Same | Same |
| Documents / Notes child tabs | Requires saved record | Same disabled guard | DN-01 retained |

No fixed section height is imposed; legitimate row counts, wrapping, collapsed sections, validation and previews can affect natural height. Metadata-only placeholder may not exactly reproduce full server schema widths until the saved grid is loaded. Actual pixel-level comparison and empty grid metadata failure/retry behavior remain open. No actual screenshot is claimed.
