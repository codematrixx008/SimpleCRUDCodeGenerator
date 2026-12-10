/* =========================================================================
   Public model API.

   The document model is split by concern:
     helpers.ts     tiny shared utilities
     defaults.ts    built-in template schemas
     normalize.ts   friendly JSON -> internal schemas
     factory.ts     document + node factories
     tree.ts        lookups, updates, inserts, ordering, layout
     stats.ts       counts, table lookup, validation
     finalSchema.ts FinalUISchema export

   Import everything from `../model` so modules can be reorganised later
   without touching call sites.
   ========================================================================= */

export * from './helpers';
export * from './defaults';
export * from './normalize';
export * from './factory';
export * from './tree';
export * from './stats';
export * from './finalSchema';
export * from './menuActions';
export * from './pageList';
export * from './grid';

export * from './databaseMetadata';

export * from './metadataChanges';
