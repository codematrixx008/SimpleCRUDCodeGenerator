# SmartOffice Code Generator V2
Phase05 cumulative source: Metadata, Designer, private project-wide generation and Generated Source Explorer. See package START_HERE.md and RUN_GUIDE.md. Native acceptance pending.

Project generation uses one committed snapshot; arbitrary unsupported roots block. No native acceptance claim.

## GCF-V1 generated source formatting
Generation now requires Node.js and local npm dev dependencies (run `npm ci --include=dev` before generating). `npm run test:generated-formatting` exercises the actual local Prettier worker. The common private writer formats C#/TS/TSX before final hashing and publication. Missing formatter dependencies stop generation with a clear error; no unformatted fallback. No new DB changes. Native acceptance pending.
