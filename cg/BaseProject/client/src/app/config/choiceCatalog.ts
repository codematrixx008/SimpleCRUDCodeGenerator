/**
 * Retained compatibility entry point for older imports.
 *
 * V2 choice lists are owned exclusively by the configured .NET API. Do not
 * import JSON fixtures or seed browser storage from this frontend module.
 * Initial catalog data belongs to server-side SQL initialization.
 */
export function configureAppChoiceCatalog(): void {
  // Intentionally empty: the API-backed AppChoicesProvider loads runtime options.
}
