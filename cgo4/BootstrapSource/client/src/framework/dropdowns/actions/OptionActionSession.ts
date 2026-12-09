import { isOptionItem, type FilterValue, type OptionItem, type OptionValue } from '../dropdownOptions/contracts';
export type LookupActionResult = { status: 'selected'; item: OptionItem } | { status: 'cancelled' };
export type ManageActionResult = ({ status: 'selected'; item: OptionItem } | { status: 'closed' | 'cancelled' }) & { groupId: number; dataChanged: boolean };
export type EntityManageActionResult = ({ status: 'selected'; item: OptionItem } | { status: 'closed' | 'cancelled' }) & { dataChanged: boolean };
export type ActionResult = LookupActionResult | ManageActionResult | EntityManageActionResult;
export type ActionKind = 'lookup' | 'manage';
export interface ActionInput {
  currentValue: OptionValue | null;
  context: Readonly<Record<string, FilterValue>>;
}
export interface ActionOrigin extends ActionInput {
  callerId: string;
  fieldName: string;
  contextRevision: string;
  trigger: HTMLElement | null;
  isCurrent: () => boolean;
  onSelected: (item: OptionItem) => void;
  acceptSelection?: (item: OptionItem) => boolean;
}
export interface ActionRegistration<T> {
  kind: ActionKind;
  component: T;
  ownsDialog?: boolean;
  /** Choice management retains its group-specific result contract. */
  manageDomain?: 'entity' | 'choice';
  title?: string;
  accepts: (context: ActionInput['context']) => boolean;
}
export class OptionActionRegistry<T> {
  private entries = new Map<string, ActionRegistration<T>>();
  register(key: string, entry: ActionRegistration<T>) {
    if (!key || this.entries.has(key)) throw Error('Duplicate or invalid option action key.');
    this.entries.set(key, entry);
  }
  get(key: string, kind: ActionKind, context: ActionInput['context']) {
    const entry = this.entries.get(key);
    if (!entry || entry.kind !== kind || !entry.accepts(context)) throw Error('Unknown or incompatible option action.');
    return entry;
  }
}
export interface ActiveAction<T> {
  id: number; registration: ActionRegistration<T>; origin: ActionOrigin; busy: boolean; dataChanged: boolean;
}
/** Single-owner lifecycle; popup never receives the caller's setter. */
export class OptionActionSession<T> {
  private sequence = 0;
  private blocked = false;
  setBlocked(blocked: boolean) { this.blocked = blocked; if (blocked && this.active) this.reset(); }
  private active: ActiveAction<T> | null = null;
  constructor(private registry: OptionActionRegistry<T>, private changed: (action: ActiveAction<T> | null) => void) {}
  open(key: string, kind: ActionKind, origin: ActionOrigin): number | null {
    if (this.blocked || this.active || !origin.isCurrent()) return null;
    const context = Object.freeze({ ...origin.context });
    const registration = this.registry.get(key, kind, context);
    this.active = { id: ++this.sequence, registration, origin: { ...origin, context }, busy: false, dataChanged: false };
    this.changed(this.active);
    return this.active.id;
  }
  isActive(id: number): boolean {
    return !this.blocked && this.active?.id === id && this.active.origin.isCurrent();
  }
  setBusy(id: number, busy: boolean) {
    if (this.active?.id !== id) return;
    this.active = { ...this.active, busy }; this.changed(this.active);
  }
  markDataChanged(id: number) {
    if (this.active?.id !== id || this.active.registration.kind !== 'manage') return;
    this.active = { ...this.active, dataChanged: true }; this.changed(this.active);
  }
  complete(id: number, result: ActionResult): boolean {
    const action = this.active;
    if (!action || action.id !== id || action.busy || !result || !['selected', 'cancelled', 'closed'].includes(result.status)) return false;
    if (action.registration.kind === 'manage') {
      if (!('dataChanged' in result) || typeof result.dataChanged !== 'boolean') return false;
      if (action.registration.manageDomain === 'entity') {
        if ('groupId' in result) return false;
      } else if (!('groupId' in result) || result.groupId !== action.origin.context.groupId) return false;
    } else if (result.status === 'closed' || 'groupId' in result || 'dataChanged' in result) return false;
    if (result.status === 'selected' && (!isOptionItem(result.item) || result.item.disabled ||
        action.origin.acceptSelection && !action.origin.acceptSelection(result.item))) return false;
    this.active = null;
    this.changed(null);
    const wasCurrent = action.origin.isCurrent();
    try {
      if (result.status === 'selected' && action.origin.isCurrent()) action.origin.onSelected(result.item);
    } finally {
      queueMicrotask(() => { if (!this.active && !this.blocked && wasCurrent && action.origin.trigger?.isConnected) action.origin.trigger.focus(); });
    }
    return true;
  }
  /** Host dismissal is not a popup-originated result and must use the registered domain. */
  cancel(id: number): boolean {
    const action = this.active;
    if (!action || action.id !== id) return false;
    if (action.registration.kind === 'lookup') return this.complete(id, { status: 'cancelled' });
    if (action.registration.manageDomain === 'entity') return this.complete(id, { status: 'cancelled', dataChanged: action.dataChanged });
    const groupId = action.origin.context.groupId;
    return typeof groupId === 'number' && this.complete(id, { status: 'cancelled', groupId, dataChanged: action.dataChanged });
  }
  /** Call when the caller unmounts, parent changes, navigation/auth gate takes precedence. */
  cancelStale() {
    if (this.active && !this.active.origin.isCurrent()) { this.active = null; this.changed(null); }
  }
  reset() { this.active = null; this.changed(null); }
}
