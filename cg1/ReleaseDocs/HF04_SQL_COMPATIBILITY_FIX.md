# HF04 — Msg 207 Invalid column name CrudModuleID

## HF04 — Optional MPM registry compatibility fix
Supersedes HF03 cleanup SQL only. `database/CodeGenerator/66_Remove_Legacy_Seed_Designs.sql` now supports both schemas: neither MPM registry nor binding column installed, or both installed. A partial installation stops safely. Optional CrudModuleID is queried only in a dynamic SQL statement after checking both schema objects under the metadata transaction lock. Registered pages remain protected; no new column or migration 65 is required for cleanup. Preview remains default @Apply=0; after backup and reviewing eligible rows, explicitly set @Apply=1. No changes to application source, other SQL scripts, business data or generation validation. SQL Server execution remains unverified.
