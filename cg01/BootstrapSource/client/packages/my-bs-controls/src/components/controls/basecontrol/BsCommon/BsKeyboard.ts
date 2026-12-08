/** Keyboard policy for value controls; never override native text editing. */
export type BsEnterKeyBehavior = 'default' | 'nextField' | 'submit';
export interface BsKeyboardOptions {
    enterKeyBehavior?: BsEnterKeyBehavior;
    tabSelectsHighlightedOption?: boolean;
    escapeClearsValue?: boolean;
    deleteClearsSelection?: boolean;
    openOnFocus?: boolean;
}
export const BS_KEYBOARD_DEFAULTS: Required<BsKeyboardOptions> = {
    enterKeyBehavior: 'default', tabSelectsHighlightedOption: true,
    escapeClearsValue: false, deleteClearsSelection: true, openOnFocus: false,
};
export function resolveBsKeyboardOptions(local?: BsKeyboardOptions, parent = BS_KEYBOARD_DEFAULTS): Required<BsKeyboardOptions> {
    return {
        enterKeyBehavior: local?.enterKeyBehavior ?? parent.enterKeyBehavior,
        tabSelectsHighlightedOption: local?.tabSelectsHighlightedOption ?? parent.tabSelectsHighlightedOption,
        escapeClearsValue: local?.escapeClearsValue ?? parent.escapeClearsValue,
        deleteClearsSelection: local?.deleteClearsSelection ?? parent.deleteClearsSelection,
        openOnFocus: local?.openOnFocus ?? parent.openOnFocus,
    };
}
export function eligibleOption<T extends { value: string; disabled?: boolean }>(rows: readonly T[], identity: string | undefined, unavailable = false): T | undefined {
    if (unavailable || identity === undefined) return undefined;
    return rows.find(row => row.value === identity && !row.disabled);
}
/** Enter-as-Tab is opt-in, local to the owning dialog/form, and never submits at the boundary. */
export function handleBsFieldEnter(event: { key: string; currentTarget: HTMLElement; preventDefault(): void; defaultPrevented: boolean; nativeEvent: { isComposing?: boolean }; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean; shiftKey?: boolean; repeat?: boolean }, behavior: BsEnterKeyBehavior) {
    if (event.key !== 'Enter' || event.defaultPrevented || event.nativeEvent.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const target = event.currentTarget;
    if (target.matches(':disabled,[readonly],textarea,[contenteditable=true]')) return;
    if (behavior === 'default') return;
    if (event.repeat) { event.preventDefault(); return; }
    const form = target.closest('form');
    if (behavior === 'submit') {
        if (form) { event.preventDefault(); form.requestSubmit(); }
        return;
    }
    const scope = target.closest('form,[role=dialog]');
    if (!scope) return;
    event.preventDefault();
    const fields = Array.from(scope.querySelectorAll<HTMLElement>('input:not([type=hidden]):not([type=button]):not([type=submit]):not([type=file]),select,textarea,[role=combobox]'))
        .filter(field => field.closest('form,[role=dialog]') === scope && field.tabIndex >= 0 && !field.matches(':disabled,[readonly],[aria-disabled=true]') && !field.closest('[hidden],[inert],[aria-hidden=true]') && field.getClientRects().length > 0 && field.ownerDocument.defaultView?.getComputedStyle(field).visibility !== 'hidden');
    const index = fields.indexOf(target);
    if (index >= 0) fields[index + 1]?.focus();
}
