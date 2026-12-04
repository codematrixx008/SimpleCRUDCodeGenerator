import type { BsToolbarAction } from './BsActionTypes';

/** Declarative metadata for quick actions and All Menu items. */
export type BsSectionActionSchema = Omit<BsToolbarAction, 'onClick' | 'id'> & {
  id: string; // Section/row actions retain their existing string ID contract.
  /** Simple pages may use inline handlers; schema-driven pages may use onAction(id). */
  onClick?: () => void;
};

export type BsSectionActionHandler = (actionId: string) => void;

export interface BsLegacySectionOption {
  label: string;
  onClick: () => void;
}

/** Preserve existing menu-only section options during migration. */
export function bsSectionOptionsToActions(options: readonly BsLegacySectionOption[]): BsSectionActionSchema[] {
  return options.map((option, index) => ({
    id: `legacy-${index}`,
    label: option.label,
    onClick: option.onClick,
  }));
}

/**
 * Resolve one action schema into runnable commands, preserving metadata.
 * If a handler is missing, disable the command rather than making it a no-op.
 */
export function resolveBsSectionActions(
  actions: readonly (BsSectionActionSchema | BsToolbarAction)[],
  onAction?: BsSectionActionHandler,
): BsToolbarAction[] {
  return actions.map(action => {
    // Built-in actions retain numeric IDs. Legacy custom callbacks still receive strings.
    const id = action.id;
    const handler = action.onClick ?? (onAction && typeof id === 'string'
      ? () => onAction(id)
      : undefined);
    return {
      ...action,
      disabled: Boolean(action.disabled || !handler),
      onClick: handler ?? (() => undefined),
    };
  });
}
