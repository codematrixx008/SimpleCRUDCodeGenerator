import type { PreferenceChanges, PreferencesSnapshot } from './accountPreferencesSnapshot';

interface Options {
  initial?: PreferencesSnapshot;
  isCurrent: () => boolean;
  read: (etag: string | null, signal: AbortSignal) => Promise<PreferencesSnapshot | null>;
  write: (changes: PreferenceChanges, signal: AbortSignal) => Promise<PreferencesSnapshot>;
  accept: (snapshot: PreferencesSnapshot) => void;
  readFailed: (error: unknown, hasSnapshot: boolean) => void;
  writeFailed: () => void;
  writeSucceeded: () => void;
  isAccessDenied: (error: unknown) => boolean;
  isAccountChanged?: (error: unknown) => boolean;
  accountChanged?: () => void;
}

/** One read at a time. A write invalidates the preceding read and may defer the next one. */
export function createAccountPreferencesSync(options: Options) {
  let snapshot = options.initial;
  const lifetime = new AbortController();
  let activeRead: AbortController | undefined;
  let writeQueue = Promise.resolve();
  let pendingWrites = 0;
  let needsRefresh = false;
  let checkedAt = 0;

  const current = () => !lifetime.signal.aborted && options.isCurrent();

  function stopForAccountChange(error: unknown): boolean {
    if (!options.isAccountChanged?.(error)) return false;
    snapshot = undefined;
    lifetime.abort();
    activeRead?.abort();
    options.accountChanged?.();
    return true;
  }

  function accept(next: PreferencesSnapshot) {
    snapshot = next;
    options.accept(next);
  }

  function refreshIfNeeded() {
    if (!needsRefresh || activeRead || pendingWrites) return;
    needsRefresh = false;
    refresh();
  }

  function refresh(): void {
    if (!current() || activeRead) return;
    if (pendingWrites) {
      needsRefresh = true;
      return;
    }

    const request = new AbortController();
    activeRead = request;
    checkedAt = Date.now();
    const etag = snapshot?.etag ?? null;
    // An invalidation can arrive after the server read the old snapshot.
    const isActive = () => current() && !request.signal.aborted && !needsRefresh;

    void (async () => {
      try {
        let next = await options.read(etag, request.signal);
        if (!isActive()) return;
        if (!next && !etag) {
          next = await options.read(null, request.signal);
          if (!isActive()) return;
          if (!next) throw Error('An account preferences response is required.');
        }
        if (next) accept(next);
      } catch (error) {
        if (!isActive()) return;
        if (stopForAccountChange(error)) return;
        if (options.isAccessDenied(error)) snapshot = undefined;
        options.readFailed(error, snapshot !== undefined);
      } finally {
        if (activeRead === request) {
          activeRead = undefined;
          refreshIfNeeded();
        }
      }
    })();
  }

  function update(changes: PreferenceChanges): void {
    if (!current() || !snapshot || Object.keys(changes).length === 0) return;
    pendingWrites++;
    if (activeRead) {
      activeRead.abort();
      activeRead = undefined;
      needsRefresh = true;
    }
    writeQueue = writeQueue.then(async () => {
      if (!current()) return;
      try {
        const next = await options.write(changes, lifetime.signal);
        if (!current()) return;
        accept(next);
        options.writeSucceeded();
      } catch (error) {
        if (current() && !stopForAccountChange(error)) options.writeFailed();
      }
    }).finally(() => {
      pendingWrites--;
      refreshIfNeeded();
    });
  }

  return {
    refresh,
    invalidate() {
      if (activeRead || pendingWrites) needsRefresh = true;
      else refresh();
    },
    update,
    version: () => snapshot?.etag,
    lastCheck: () => checkedAt,
    dispose() {
      lifetime.abort();
      activeRead?.abort();
    },
  };
}
