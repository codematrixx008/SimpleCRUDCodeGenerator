/** Generic, application-agnostic entity context relationships.
 * A link is an explicit stable-ID association, never inferred from display names or tab order.
 * This library has no knowledge of Contact, Household, Policy, or any data API.
 */
export interface BsContextLink {
  sourceId: string;
  targetId: string;
}
export interface BsContextRelationship {
  sourceContextKey: string;
  targetContextKey: string;
  /** Multiple links implement one-to-many and many-to-many relations. */
  links: readonly BsContextLink[];
  /** Missing context fails closed when the link is required for the target List. */
  required?: boolean;
}
export type BsContextScope =
  | { status: 'unrestricted'; ids: null; usedSources: readonly string[] }
  | { status: 'missing'; ids: readonly []; usedSources: readonly string[]; missingContext: string }
  | { status: 'scoped'; ids: readonly string[]; usedSources: readonly string[] };

/** All active relations intersect. No source is implicitly discovered from tab position. */
export function bsResolveContextScope(
  targetContextKey: string,
  contextIds: Readonly<Record<string, string>> = {},
  relations: readonly BsContextRelationship[] = [],
): BsContextScope {
  const rules = relations.filter(rule => rule.targetContextKey === targetContextKey);
  let candidate: Set<string> | null = null;
  const usedSources: string[] = [];
  for (const rule of rules) {
    const sourceId = contextIds[rule.sourceContextKey];
    if (!sourceId) {
      if (rule.required) return {
        status: 'missing', ids: [], usedSources, missingContext: rule.sourceContextKey,
      };
      continue;
    }
    usedSources.push(rule.sourceContextKey);
    const matches = new Set(rule.links.filter(link => link.sourceId === sourceId).map(link => link.targetId));
    if (candidate === null) candidate = matches;
    else {
      const existing = candidate as Set<string>;
      candidate = new Set<string>([...existing].filter((id: string) => matches.has(id)));
    }
  }
  return candidate === null
    ? { status: 'unrestricted', ids: null, usedSources }
    : { status: 'scoped', ids: [...candidate].sort(), usedSources };
}

/** Deterministic query identity. Include this with user search/data-source state in cache keys. */
export function bsContextQueryKey(
  target: string,
  contextIds: Readonly<Record<string, string>> = {},
  relations: readonly BsContextRelationship[] = [],
): string {
  const scope = bsResolveContextScope(target, contextIds, relations);
  return JSON.stringify([target, scope.status, scope.status === 'missing' ? scope.missingContext : null,
    scope.status === 'scoped' ? scope.ids : null,
    scope.usedSources.map(key => [key, contextIds[key]])]);
}

/** Clear only explicitly dependent selections, transitively; unrelated modules survive. */
export function bsPruneDependentContexts(
  contextIds: Readonly<Record<string, string>> = {},
  changedContextKey: string,
  relations: readonly BsContextRelationship[] = [],
): Record<string, string> {
  const next = { ...contextIds };
  const pending = [changedContextKey], seen = new Set<string>(pending);
  while (pending.length) {
    const source = pending.shift()!;
    for (const rule of relations) {
      if (rule.sourceContextKey !== source || seen.has(rule.targetContextKey)) continue;
      seen.add(rule.targetContextKey);
      delete next[rule.targetContextKey];
      pending.push(rule.targetContextKey);
    }
  }
  return next;
}
