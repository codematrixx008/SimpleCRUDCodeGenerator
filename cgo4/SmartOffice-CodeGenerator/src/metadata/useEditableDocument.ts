import { useState } from 'react';
import { useGuardDocument } from '../workspace/NavigationGuard';
import { getApiFailure } from '../util/httpClient';

import { sameDocument } from '../model/metadataChanges';
import { getDraftKey, readDraft, removeDraft, writeDraft } from '../services/draftService';

export function useEditableDocument<T>(key: string, initial: T, commit: (original: T, value: T) => Promise<T>,
  upgradeDraft?: (snapshot: { original: T; value: T }) => { original: T; value: T },
  registerGuard = true,
) {
  const storageKey = getDraftKey(key);
  const [restored] = useState(() => {
    const snapshot = readDraft(storageKey, initial);
    return upgradeDraft ? upgradeDraft(snapshot) : snapshot;
  });
  const [original, setOriginal] = useState(restored.original);
  const [saved, setSaved] = useState(restored.value);
  const [value, setValue] = useState(restored.value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const dirty = !sameDocument(value, saved);
  const pending = !sameDocument(value, original);
  const saveDraft = () => {
    try {
      writeDraft(storageKey, { original, value });
      setSaved(value);
      setError('');
      setMessage('Draft saved.');
      return true;
    } catch {
      setError('Could not save draft.');
      return false;
    }
  };
  const discard = () => { setValue(saved); return true; };
  const reset = () => {
    try { removeDraft(storageKey); }
    catch { setError('Could not remove draft.'); return false; }
    setOriginal(initial);
    setSaved(initial);
    setValue(initial);
    setError('');
    setMessage('');
    return true;
  };
  const finalSave = async () => {
    if (busy || !pending) return;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const result = await commit(original, value);
      setOriginal(result);
      setValue(result);
      setSaved(result);
      try { removeDraft(storageKey); }
      catch { setError('Saved to database, but could not clear the local draft.'); }
      setMessage('Saved.');
    } catch (failure) {
      const details = getApiFailure(failure);
      setError(Object.values(details.fields).join("; ") || details.message);
    } finally {
      setBusy(false);
    }
  };
  useGuardDocument({ dirty, busy, saveDraft, discard }, registerGuard);
  return { value, setValue, original, dirty, pending, busy, error, message, saveDraft, finalSave, reset };
}
