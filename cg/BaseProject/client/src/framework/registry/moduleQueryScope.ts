import type { ModuleContextView } from './moduleTypes';

/** Resolve the existing placement policy for a mounted List or a proposed List target. */
export function moduleQueryScope(context?: ModuleContextView) {
  let error: string | null = !context ? 'Module context service is unavailable.'
    : context.missingKeys.length ? `Select ${context.missingKeys.join(', ')} before opening this page.`
    : context.requiresPolicy && !context.policy ? 'This module placement has no context policy.' : null;
  let queryContextIds: Record<string, string> | undefined;
  if (!error && context?.policy) {
    try {
      queryContextIds = context.policy.queryContextIds(context.contextIds);
      if (context.requiresPolicy && !Object.values(queryContextIds).some(id => id.trim()))
        error = 'This module placement requires a non-empty query scope.';
    } catch (issue) {
      error = issue instanceof Error ? issue.message : String(issue);
    }
  }
  return { error, queryContextIds };
}
