# Phase 05 HF02 — Section context rendering compile fix

Owner-reported CS0117 at SectionGridTokenBuilder.cs line 21: SectionContextBinding does not contain a definition for Render.

Root cause: V1 SectionContextBinding.Render was not carried into the V2 Designer-only contract. Restore the exact V1 rendering expression mapping as a private RenderContextBindings helper in the generation token builder, rather than adding generation behavior to the Designer contract. ParentKey/Int32 -> parentId; ParentKey/String -> String(parentId); ResolvedOwnerTypeId/Int32 -> typeId. JSON serialization of names and invalid-binding rejection are preserved. Empty bindings still emit `{ }`.

Replace only Server/CodeGeneration/TokenBuilders/SectionGridTokenBuilder.cs in the current Phase05 HF01 local installation. HF01 RepositoryServiceTokenBuilder.cs remains fixed and unchanged. No SQL, packages, templates, other source files or Designer contracts changed. Rebuild CodeGenerator.Api. Native compilation not executed: SDK absent. Static source comparison and package integrity checks performed; generated runtime behavior not executed.

Use HF02 as the new cumulative baseline. Drawer remains outside the current development scope; Component discussion remains on hold.
