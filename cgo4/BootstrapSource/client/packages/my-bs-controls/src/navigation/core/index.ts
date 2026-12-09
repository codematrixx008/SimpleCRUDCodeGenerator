export * from '../registry';
export * from '../coordinator';
export * from './save';
export interface BsNavigationSnapshot<RecordId extends string | number = string> {
  workspace: string;
  parentId: import('../registry').BsTabId;
  childId: import('../registry').BsTabId;
  recordId: RecordId | null;
  /** Only registered upstream identities, never records, drafts or grid selection. */
  contextIds?: Record<string, RecordId>;
}
export interface BsNavigationBinding<T> { getSnapshot(): T; commitApproved(target: T): void }
export interface BsSubscribedNavigationBinding<T> extends BsNavigationBinding<T> {
  subscribe(listener: () => void): () => void;
}
export interface BsNavigationState<RecordId extends string | number = string> {
  current: BsNavigationSnapshot<RecordId>;
  lastChildByParent: Record<string, import('../registry').BsTabId>;
}
/** Both adapters use the same atomic state transition, including typed ID keys. */
export function createNavigationState<R extends string | number>(initial: BsNavigationSnapshot<R>): BsNavigationState<R> {
  return { current: { ...initial }, lastChildByParent: { [JSON.stringify(initial.parentId)]: initial.childId } };
}
export function commitNavigationState<R extends string | number>(state: BsNavigationState<R>, target: BsNavigationSnapshot<R>): BsNavigationState<R> {
  return { current: { ...target }, lastChildByParent: { ...state.lastChildByParent, [JSON.stringify(target.parentId)]: target.childId } };
}

export * from './recordCursor';
