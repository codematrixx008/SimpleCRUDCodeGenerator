export function safeRichLink(input: unknown, allowRelative = false): string | undefined {
  if (typeof input !== 'string') return;
  const value = input.trim();
  if (/[\u0000-\u0020\u007f\\]/.test(value)) return;
  if (allowRelative && /^\/(?!\/)/.test(value)) return value;
  if (!/^(?:https?:\/\/|mailto:|tel:)/i.test(value)) return;
  try {
    const url = new URL(value);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      if (!url.hostname || url.username || url.password) return;
    } else if (!url.pathname) return;
    return value;
  } catch {
    return;
  }
}
