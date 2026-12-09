/** Place a measured fixed-position column popup within the current layout viewport. */
export function columnMenuPosition(
  anchor: { x: number; y: number },
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  margin = 8,
) {
  const left = Math.max(margin, Math.min(anchor.x, viewport.width - size.width - margin));
  const top = Math.max(margin, Math.min(anchor.y, viewport.height - size.height - margin));
  return { left, top };
}
