import { useBsOptionalPageContext } from 'my-bs-controls';
import { moduleByKey, isNavigableModule } from '../../registry/moduleRegistry';
import { useToolbarActionIds } from './useToolbarActionIds';

export function useSectionToolbarActionIds(sectionId: string): readonly number[] | undefined {
  const page = useBsOptionalPageContext();
  const childTabId = page?.childId;
  const module = page ? moduleByKey(page.moduleKey) : undefined;
  const leaf = module && isNavigableModule(module) ? module.children.find(child => child.id === childTabId) : undefined;
  return useToolbarActionIds(childTabId, leaf?.sectionToolbarActionIds?.[sectionId], sectionId);
}
