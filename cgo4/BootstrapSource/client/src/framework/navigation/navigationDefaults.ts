/** Product defaults are supplied before store/router construction. */
export const defaultNavigation = { workspace: '', recordContextKey: '' };
export function configureNavigation(defaults: { workspace: string; recordContextKey: string }) {
  Object.assign(defaultNavigation, defaults);
}
