import { lazy, Suspense, useMemo, type ComponentType, type ReactNode } from 'react';
import { BsErrorBoundary } from '../reliability/BsErrorBoundary';

/** Module-published capabilities are explicit, injectable and never registered globally. */
export type BsModuleCapabilityLoader = () => Promise<{ default: ComponentType<any> }>;
export type BsModuleCapabilityRegistry = Readonly<Record<string, Readonly<Record<string, BsModuleCapabilityLoader>>>>;
export interface BsCapabilityOwner { moduleKey: string; recordId: string }

export function createBsModuleCapabilities(registry: BsModuleCapabilityRegistry): BsModuleCapabilityRegistry {
  for (const [moduleKey, capabilities] of Object.entries(registry)) {
    if (!moduleKey.trim()) throw new Error('Capability module key cannot be empty.');
    for (const [name, loader] of Object.entries(capabilities)) {
      if (!name.trim() || typeof loader !== 'function')
        throw new Error(`Invalid capability '${moduleKey}/${name}'.`);
    }
  }
  return registry;
}

export interface BsModuleComponentHostProps {
  registry: BsModuleCapabilityRegistry;
  moduleKey: string;
  capability: string;
  /** Required for owner-scoped embedded sections; fail closed on missing identity. */
  owner: BsCapabilityOwner;
  componentProps?: Record<string, unknown>;
  fallback?: ReactNode;
  missing?: ReactNode;
  errorTitle?: string;
}
/** Optional lazy capability host. Direct <PhoneNumbersSection owner={...}/> also stays supported. */
export function BsModuleComponentHost({ registry, moduleKey, capability, owner,
  componentProps, fallback = null, missing = null, errorTitle }: BsModuleComponentHostProps) {
  const loader = registry[moduleKey]?.[capability];
  const Component = useMemo(() => loader ? lazy(loader) : null, [loader]);
  if (!owner?.moduleKey?.trim() || !owner.recordId?.trim()) return null;
  if (!Component) return <>{missing}</>;
  const scope = `${moduleKey}:${capability}:${owner.moduleKey}:${owner.recordId}`;
  return <BsErrorBoundary scopeKey={scope} title={errorTitle ?? `${moduleKey} could not be loaded.`}>
    <Suspense fallback={fallback}>
      <Component key={scope} {...componentProps} owner={owner} />
    </Suspense>
  </BsErrorBoundary>;
}
