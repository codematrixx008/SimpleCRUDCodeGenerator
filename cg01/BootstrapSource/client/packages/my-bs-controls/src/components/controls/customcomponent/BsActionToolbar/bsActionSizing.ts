/** Visible quick buttons must fit alongside the always-available All Menu. */
export function bsActionSlotWidth(compact = true, sectionGrid = false): number {
  // Section Grid buttons are 25px wide with a 3px gap; its All Menu is 28px.
  // Other toolbars keep their existing compact (31px) / regular (40px) slots.
  if (!compact) return 40;
  if (sectionGrid) return 28;
  return 31;
}

export function bsVisibleQuickActionCount(
  width: number,
  available: number,
  compact = true,
  sectionGrid = false,
): number {
  const slot = bsActionSlotWidth(compact, sectionGrid);
  return Math.min(available, Math.max(0, Math.floor((width - slot) / slot)));
}
