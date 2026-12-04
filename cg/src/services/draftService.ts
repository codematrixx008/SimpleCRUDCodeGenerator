export interface DraftSnapshot<T> {
  original: T;
  value: T;
}

export function getDraftKey(key: string): string {
  const scope = import.meta.env.VITE_DRAFT_SCOPE || 'default';
  return `smartoffice-cg-draft-v1:${scope}:${key}`;
}

export function readDraft<T>(key: string, initial: T): DraftSnapshot<T> {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const draft = JSON.parse(raw) as DraftSnapshot<T>;
      if (draft && 'original' in draft && 'value' in draft) return draft;
    }
  } catch {
    // An unreadable or unavailable local draft must not prevent loading the live metadata.
  }
  return { original: initial, value: initial };
}

export function writeDraft<T>(key: string, draft: DraftSnapshot<T>): void {
  localStorage.setItem(key, JSON.stringify(draft));
}

export function removeDraft(key: string): void {
  localStorage.removeItem(key);
}
