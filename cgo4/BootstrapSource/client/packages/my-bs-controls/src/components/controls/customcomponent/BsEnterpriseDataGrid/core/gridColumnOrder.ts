/** Move to the target's original index, so dropping right moves after it and left before it. */
export function bsMoveGridColumnOrder(order: string[], from: string, target: number): string[] {
  if (!order.includes(from) || !Number.isInteger(target) || target < 0 || target >= order.length || order.indexOf(from) === target) return order;
  const next = order.filter(id => id !== from);
  next.splice(target, 0, from);
  return next;
}
