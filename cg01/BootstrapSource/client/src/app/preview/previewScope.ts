/** Scope shared by open and speculative preview requests. */
export function recordPreviewUserScope(baseUrl: string, scopeKey: string, userId: number, revision: number): string {
  return JSON.stringify([baseUrl, scopeKey, userId, revision]);
}
