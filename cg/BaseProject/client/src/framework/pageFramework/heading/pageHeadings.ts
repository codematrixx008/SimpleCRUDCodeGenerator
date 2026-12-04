import type { StoreState } from '../../data/appData.types';
import type { AppNavigationState } from '../../navigation/appNavigation';
import { parentById } from '../../registry/moduleRegistry';
import { registeredModules } from '../../registry/moduleRegistry';
import type { BsPageHeading } from 'my-bs-controls';
/** Header context is declared by the module; unrelated entities never become Employee records. */
export function getPageHeadings(
  navigation: AppNavigationState,
  data: StoreState,
  registry = registeredModules,
  text: (key: string, fallback: string) => string = (_key, fallback) => fallback,
): BsPageHeading[] {
  const module = parentById(navigation.parentId, registry)!,
    page = module.children.find((page) => page.id === navigation.childId)!;
  const moduleLabel = text(module.labelKey ?? `tabs.${module.id}`, module.label);
  const pageLabel = text(page.labelKey ?? `tabs.${page.id}`, page.label);
  const context =
    module.headerContextKey &&
    registry.find((owner) => owner.contextKey === module.headerContextKey);
  if (context) {
    if (context.id === module.id && page.kind === 'list')
      return [{ tab: moduleLabel, value: pageLabel }];
    const id =
      context.id === module.id
        ? (navigation.recordId ?? navigation.contextIds?.[context.contextKey!])
        : navigation.contextIds?.[context.contextKey!];
    const name = id ? context.recordTitle?.(data, id) : undefined;
    const contextPage = context.children.find((entry) => entry.id === context.defaultChildId)!;
    const levels: BsPageHeading[] = [
      {
        tab: text(context.labelKey ?? `tabs.${context.id}`, context.label),
        value: name || text(contextPage.labelKey ?? `tabs.${contextPage.id}`, contextPage.label),
        ...(id && name ? { recordId: id } : {}),
      },
    ];
    if (context.id !== module.id) levels.push({ tab: moduleLabel, value: pageLabel });
    return levels;
  }
  const id = navigation.recordId,
    name = id ? module.recordTitle?.(data, id) : undefined;
  return [{ tab: moduleLabel, value: name ?? pageLabel, ...(id ? { recordId: id } : {}) }];
}
