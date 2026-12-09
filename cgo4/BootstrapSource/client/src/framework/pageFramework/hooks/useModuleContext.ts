import { useAppServices } from '../../runtime/FrameworkServicesProvider';
import { moduleQueryScope } from '../../registry/moduleQueryScope';

/** Thin page adapter: all required keys, fail-closed scope, no module-specific logic. */
export function useModuleContext() {
  const context = useAppServices().moduleContext;
  return { ...context, contextIds: context?.contextIds ?? {}, ...moduleQueryScope(context) };
}
