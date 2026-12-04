const phonePattern = /^\+?(?:[0-9]+|\([0-9]+\)[0-9]*)(?:[ .-][0-9]+|[ .-]?\([0-9]+\)[0-9]*)*$/;

/** Keep the entered grouping and country prefix in the API value. */
export function normalizePhoneText(value: string | null): string | null {
  return value?.trim() || null;
}

export function isPhoneText(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const text = normalizePhoneText(value);
  if (!text || !phonePattern.test(text)) return false;
  if (text.startsWith('+') && !/^\+[1-9]/.test(text)) return false;
  const digits = text.replace(/[^0-9]/g, '').length;
  return digits >= 7 && digits <= 15;
}
