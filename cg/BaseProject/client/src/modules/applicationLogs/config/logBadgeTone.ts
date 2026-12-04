/** Keep saved/unknown values neutral across the list and detail sections. */
export function logLevelTone(value: unknown) {
  return value === 'Error' || value === 'Critical'
    ? 'danger'
    : value === 'Warning'
      ? 'warning'
      : value === 'Information'
        ? 'info'
        : 'neutral';
}

export function logHttpTone(value: unknown) {
  const status = Number(value);
  if (!Number.isInteger(status)) return 'neutral';
  if (status >= 500 && status <= 599) return 'danger';
  if (status >= 400 && status <= 499) return 'warning';
  if (status >= 200 && status <= 299) return 'success';
  return 'neutral';
}
