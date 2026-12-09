import type { BsTabSelection } from './registry';
/** No Redux/router, dialogs, or app models: host provides all side-effects. */
export type BsNavigationDecision = 'save' | 'discard' | 'cancel';
export interface BsPendingPage {
  isDirty(): boolean;
  save(): boolean | Promise<boolean>;
  discard(): boolean | Promise<boolean>;
}
export class BsDirtyPageRegistry {
  private readonly pages = new Map<string, BsPendingPage>();
  private readonly overlays: Array<{ key: string; page: BsPendingPage }> = [];
  register(key: string, page: BsPendingPage): () => void {
    this.pages.set(key, page);
    return () => { if (this.pages.get(key) === page) this.pages.delete(key); };
  }
  get(key: string): BsPendingPage | undefined { return this.pages.get(key); }
  registerOverlay(key: string, page: BsPendingPage): () => void {
    const entry = { key, page }; this.overlays.push(entry);
    return () => { const index = this.overlays.indexOf(entry); if (index >= 0) this.overlays.splice(index, 1); };
  }
  getPendingForScope(key: string): BsPendingPage[] {
    const main=this.pages.get(key);
    return this.overlays.filter(entry=>entry.key===key).reverse().map(entry=>entry.page).concat(main?[main]:[]);
  }
  getPending(key: string): BsPendingPage[] {
    const active = this.pages.get(key);
    return [...this.overlays].reverse().map(entry => entry.page).concat(active ? [active] : []);
  }
}
export interface BsNavigationTarget extends BsTabSelection { recordId?: string | number | null }
export interface BsNavigationOptions {
  activePageKey(): string;
  canNavigate(target: BsNavigationTarget): boolean;
  commit(target: BsNavigationTarget): void;
  prompt(pageKey: string, target: BsNavigationTarget): BsNavigationDecision | Promise<BsNavigationDecision>;
  pendingPages: BsDirtyPageRegistry;
  pendingPagesFor?: (key: string) => BsPendingPage[];
  onError?: (error: unknown) => void;
}
/** Serial async transition; neither tab selection nor record context is committed early. */
export class BsNavigationCoordinator {
  private pending = false;
  constructor(private readonly options: BsNavigationOptions) {}
  navigate(target: BsNavigationTarget): Promise<boolean> { return this.execute(target,true); }
  /** Router hosts authorize without an early store/history commit. Same lock and rules. */
  authorize(target: BsNavigationTarget): Promise<boolean> { return this.execute(target,false); }
  private async execute(target: BsNavigationTarget, commit: boolean): Promise<boolean> {
    if (this.pending) return false;
    this.pending = true;
    try {
      if (!this.options.canNavigate(target)) return false;
      const pageKey = this.options.activePageKey();
      const processed = new Set<BsPendingPage>();
      for (;;) {
        const page = (this.options.pendingPagesFor?.(pageKey) ?? this.options.pendingPages.getPending(pageKey))
          .find(page=>!processed.has(page)&&page.isDirty());
        if(!page)break;
        processed.add(page);
        const choice = await this.options.prompt(pageKey, target);
        if (choice === 'cancel') return false;
        if (choice === 'save' && await page.save() !== true) return false;
        if (choice === 'discard' && await page.discard() === false) return false;
      }
      if (!this.options.canNavigate(target)) return false;
      if(commit)this.options.commit(target);
      return true;
    } catch (error) { this.options.onError?.(error); return false; }
    finally { this.pending = false; }
  }
}
