/** Reveal an already-mounted field through the existing section toggle contract.
 * Never unhide conditional fields, change tabs, or search another form's DOM.
 */
export async function revealSectionField(
  target: HTMLElement,
  isCurrent: () => boolean = () => true,
): Promise<boolean> {
  const available = () => isCurrent() && target.isConnected;
  if (!available()) return false;
  const panels: HTMLElement[] = [];
  for (let node: HTMLElement | null = target; node; node = node.parentElement) {
    if (node.hidden && !node.classList.contains('bs-section__body')) return false;
    if (node.classList.contains('bs-section__body')) panels.unshift(node);
  }
  for (const panel of panels) {
    if (!available()) return false;
    if (!panel.hidden) continue;
    const section = panel.parentElement;
    const toggle = section?.querySelector<HTMLButtonElement>(
      ':scope > .bs-section__header > .bs-section__toggle[aria-expanded="false"]',
    );
    if (!toggle || toggle.disabled || toggle.getAttribute('aria-controls') !== panel.id) return false;
    toggle.click();
    // Wait for the controlled/uncontrolled section's React commit before revealing descendants.
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    if (!available() || panel.hidden) return false;
  }
  return available() && !target.closest('[hidden], [inert]') && target.getClientRects().length > 0;
}
