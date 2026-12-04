/** Pure, framework-independent action policy for toolbars and custom buttons.
 * UI authorization is advisory: persistence/API layers MUST enforce permissions again. */
export interface BsSectionActionPolicy {
  id: string;
  visible?: boolean;
  permitted?: boolean;
  disabled?: boolean;
  busy?: boolean;
  /** Optional for actions needing a record ID; use the view.onEdit/onDelete handlers. */
  execute?: () => void | Promise<void>;
}
export interface BsResolvedSectionAction {
  id: string; visible: boolean; enabled: boolean; invoke: () => Promise<boolean>;
}
export function resolveBsSectionAction(policy: BsSectionActionPolicy): BsResolvedSectionAction {
  const visible = policy.visible !== false && policy.permitted === true;
  const enabled = visible && policy.disabled !== true && policy.busy !== true;
  return { id: policy.id, visible, enabled, invoke: async () => {
    if (!enabled || !policy.execute) return false;
    await policy.execute();
    return true;
  } };
}
