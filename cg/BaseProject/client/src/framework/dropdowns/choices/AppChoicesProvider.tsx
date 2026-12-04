import { API_MUTATION_COMMITTED_EVENT, getAccountSessionRevision, type ApiMutationCommitted } from '../../userContext/accountSession';
import { useAppSelector } from '../../state/hooks';
import { useBsMessages } from 'my-bs-controls';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { readChoiceGroup, replaceChoiceGroup, mergeChoiceSnapshot, joinChoiceGroupRead, type ChoiceGroupRead } from './data/groupRefresh';
import { AppChoiceService } from '../../../modules/appChoices/data/appChoice.service';
import { loadAppChoiceGroups } from '../../../modules/appChoicesGroups/data/appChoiceGroupCatalog.api';
import { getChoiceUsage, listAppChoices } from '../../../modules/appChoices/data/appChoiceCatalog.api';
import type { ChoiceValueMode, AppChoiceEntity } from '../../../modules/appChoices/model/AppChoiceModel';
import {
  optionsForGroup,
  choiceLabelsForGroup,
  type AppChoice,
  type AppChoiceGroup,
} from './data/appChoiceRepository';

interface ChoiceState {
  appChoices: AppChoice[];
  appChoiceGroups: AppChoiceGroup[];
  loading: boolean;
  error: string;
  referenceStatus: (group: number, name: string) => 'used' | 'unused' | 'unknown';
  isChoiceReferenced: (group: number, name: string) => boolean;
  options: (group: number, value?: string, mode?: ChoiceValueMode) =>
    { value: string; label: string; disabled: boolean }[];
  labelsForGroup: (group: number, mode?: ChoiceValueMode) => Map<string, string>;
  saveAppChoice: (choice: AppChoice) => Promise<void>;
  deleteAppChoice: (id: string) => Promise<void>;
  refreshChoices: () => Promise<void>;
  refreshGroup: (group: number, committed?: boolean) => Promise<void>;
  watchGroupUsage: (group: number) => () => void;
  groupStatus: (group: number) => { loading: boolean; error: string };
  restoreAppChoices: () => boolean;
}

function mapChoice(row: AppChoiceEntity): AppChoice {
  return {
    id: String(row.id),
    groupId: row.groupId,
    code: row.choiceCode,
    name: row.choiceName,
    labels: row.labels ?? undefined,
    isActive: row.isActive,
  };
}

function useChoicesState(): ChoiceState {
  const translate = useBsMessages();
  const language = useAppSelector(state => state.preferences.uiLanguage);
  const [appChoices, setChoices] = useState<AppChoice[]>([]);
  const [appChoiceGroups, setGroups] = useState<AppChoiceGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [usage, setUsage] = useState<Record<string, 'used' | 'unused' | 'unknown'>>({});
  const current = useRef<AppChoice[]>([]);
  const groupsCurrent = useRef<AppChoiceGroup[]>([]);
  const loadingRevision = useRef(0);
  const groupRevisions = useRef(new Map<number, number>());
  const groupRequests = useRef(new Map<number, ChoiceGroupRead>());
  const alive = useRef(true);
  const fullRequest = useRef<AbortController | null>(null);
  const readSequence = useRef(0);
  const lastFullRead = useRef(0);

  const usageRevisions = useRef(new Map<number, number>());
  const usageWatchers = useRef(new Map<number, number>());
  const [groupLoading, setGroupLoading] = useState<Record<string, boolean>>({});
  const [groupErrors, setGroupErrors] = useState<Record<string, string>>({});

  const refreshUsage = useCallback(async (groupId: number, signal: AbortSignal, isCurrent: () => boolean) => {
    const revision = (usageRevisions.current.get(groupId) ?? 0) + 1;
    usageRevisions.current.set(groupId, revision);
    const relevant = [...new Set<string>(current.current.filter(choice => choice.groupId === groupId).map(choice => choice.name))];
    if (!usageWatchers.current.has(groupId)) return;
    const checks: Array<readonly [string, 'used' | 'unused' | 'unknown']> = [];
    // Retain existing usage protection, but bound simultaneous calls and cancel stale reads.
    for (let offset = 0; offset < relevant.length; offset += 8) {
      if (!isCurrent() || !usageWatchers.current.has(groupId) || usageRevisions.current.get(groupId) !== revision) return;
      checks.push(...await Promise.all(relevant.slice(offset, offset + 8).map(async name => {
        try {
          const status = await getChoiceUsage(groupId, name, { signal });
          return [name, status.complete ? status.status : 'unknown'] as const;
        } catch { return [name, 'unknown'] as const; }
      })));
    }
    if (!isCurrent() || !usageWatchers.current.has(groupId) || usageRevisions.current.get(groupId) !== revision) return;
    setUsage(previous => ({
      ...Object.fromEntries(Object.entries(previous).filter(([key]) => !key.startsWith(groupId + ':'))),
      ...Object.fromEntries(checks.map(([name, state]) => [`${groupId}:${name}`, state])),
    }));
  }, []);

  const refreshChoices = useCallback(async () => {
    const revision = ++loadingRevision.current;
    const sequence = ++readSequence.current;
    fullRequest.current?.abort();
    const request = new AbortController();
    fullRequest.current = request;
    const startingGroups = new Map<number, number>(groupRevisions.current);
    setLoading(true);
    setError('');

    try {
      const [groups, firstPage] = await Promise.all([
        loadAppChoiceGroups({ signal: request.signal }),
        listAppChoices({ page: 0, pageSize: 250 }, { signal: request.signal }),
      ]);

      // Fetch every page. The popup must never silently hide choices past page one.
      const allChoices = [...firstPage.rows];
      let page = 1;
      let hasMore = firstPage.hasMore;
      while (hasMore) {
        if (page >= 400) throw Error('AppChoices catalog exceeds its safe page limit');
        const next = await listAppChoices({ page, pageSize: 250 }, { signal: request.signal });
        if (next.hasMore && !next.rows.length) throw Error('AppChoices returned an empty continuation page');
        allChoices.push(...next.rows);
        hasMore = next.hasMore;
        page += 1;
      }
      if (loadingRevision.current !== revision || !alive.current) return;
      const rows = mergeChoiceSnapshot(allChoices.map(mapChoice), current.current, startingGroups, groupRevisions.current);
      lastFullRead.current = sequence;

      groupsCurrent.current = groups.map(group => ({
        id: group.id,
        key: group.groupKey,
        name: group.groupName,
        isActive: group.isActive,
      }));
      setGroups(groupsCurrent.current);
      // A committed group refresh may have advanced while the whole catalog was loading.
      // Preserve only those newer group snapshots, never overwrite them with the old full response.
      // A full resync can change identity or usage. Never publish an old "unused" answer.
      const checkedGroups = [...usageWatchers.current.keys()];
      for (const group of checkedGroups) {
        usageRevisions.current.set(group, (usageRevisions.current.get(group) ?? 0) + 1);
        // In-flight group usage may have started on the previous snapshot. Force one fresh generation.
        const pending = groupRequests.current.get(group);
        if (pending) pending.generation++;
      }
      setUsage({});
      current.current = rows;
      setChoices(rows);
      // Revalidate previously requested usage; never leave an open manager permanently unknown after focus.
      for (const group of checkedGroups) {
        if (!alive.current || loadingRevision.current !== revision) break;
        if (groupRequests.current.has(group)) continue; // the group read owns its usage checks
        const generation = groupRevisions.current.get(group);
        await refreshUsage(group, request.signal, () => alive.current && loadingRevision.current === revision && groupRevisions.current.get(group) === generation && !groupRequests.current.has(group));
      }
    } catch (issue) {
      if (alive.current && loadingRevision.current === revision) {
        setError(issue instanceof Error ? issue.message : 'Unable to load AppChoices');
      }
    } finally {
      if (alive.current && loadingRevision.current === revision) setLoading(false);
    }
  }, [refreshUsage]);

  useEffect(() => {
    alive.current = true;
    void refreshChoices();
    const onFocus = () => { void refreshChoices(); };
    window.addEventListener('focus', onFocus);
    return () => {
      alive.current = false;
      loadingRevision.current += 1;
      fullRequest.current?.abort();
      for (const request of groupRequests.current.values()) request.controller.abort();
      groupRequests.current.clear();
      window.removeEventListener('focus', onFocus);
    };
  }, [refreshChoices]);

  const refreshGroup = useCallback((groupId: number, committed = false): Promise<void> => {
    if (!alive.current) return Promise.resolve();
    if (committed) groupRevisions.current.set(groupId, (groupRevisions.current.get(groupId) ?? 0) + 1);
    const existing = groupRequests.current.has(groupId);
    if (!existing || committed) {
      setGroupLoading(previous => ({ ...previous, [groupId]: true }));
      setGroupErrors(previous => ({ ...previous, [groupId]: '' }));
      usageRevisions.current.set(groupId, (usageRevisions.current.get(groupId) ?? 0) + 1);
      // Never retain a potentially unsafe 'unused' usage result after a change.
      setUsage(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => !key.startsWith(groupId + ':'))));
    }
    const promise = joinChoiceGroupRead(groupRequests.current, groupId, committed, async (signal, valid) => {
      const sequence = ++readSequence.current;
      const isCurrent = () => alive.current && valid();
      try {
        const rows = await readChoiceGroup(groupId, (group, page, requestSignal) => listAppChoices({ groupId: group, page, pageSize: 250 }, { signal: requestSignal }), signal);
        if (!isCurrent()) return;
        if (lastFullRead.current <= sequence) {
          const merged = replaceChoiceGroup(current.current, groupId, rows.map(mapChoice));
          current.current = merged;
          groupRevisions.current.set(groupId, (groupRevisions.current.get(groupId) ?? 0) + 1);
          setChoices(merged);
        }
        if (usageWatchers.current.has(groupId)) await refreshUsage(groupId, signal, isCurrent);
      } catch (issue) {
        if (isCurrent()) setGroupErrors(previous => ({ ...previous, [groupId]: issue instanceof Error ? issue.message : 'Unable to refresh choice group' }));
      }
    });
    if (!existing) void promise.finally(() => { if (alive.current && !groupRequests.current.has(groupId)) setGroupLoading(previous => ({ ...previous, [groupId]: false })); });
    return promise;
  }, [refreshUsage]);

  // Only an open manager needs usage reads. Standalone writes still refresh the affected
  // option group, but no longer query the usage of every choice in a closed group.
  const watchGroupUsage = useCallback((groupId: number) => {
    const count = usageWatchers.current.get(groupId) ?? 0;
    usageWatchers.current.set(groupId, count + 1);
    if (count === 0) {
      const pending = groupRequests.current.get(groupId);
      if (pending) pending.generation++;
      void refreshGroup(groupId);
    }
    return () => {
      const remaining = (usageWatchers.current.get(groupId) ?? 1) - 1;
      if (remaining > 0) { usageWatchers.current.set(groupId, remaining); return; }
      usageWatchers.current.delete(groupId);
      usageRevisions.current.set(groupId, (usageRevisions.current.get(groupId) ?? 0) + 1);
      if (alive.current) setUsage(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => !key.startsWith(groupId + ':'))));
    };
  }, [refreshGroup]);

  // The existing reference check covers Employee and Documents. Committed writes can
  // change usage even if the choice catalog has not changed. Refresh only open groups.
  useEffect(() => {
    const onMutation = (event: Event) => {
      const detail = (event as CustomEvent<ApiMutationCommitted>).detail;
      if (detail.revision !== getAccountSessionRevision()) return;
      const path = detail.path.split('?')[0];
      const method = detail.method.toUpperCase();
      const affectsUsage = method === 'POST' && (/^\/api\/employees(?:\/delete)?$/.test(path) || /^\/api\/documents(?:\/batch|\/\d+\/lifecycle\/[^/]+)?$/.test(path)) ||
        ['PUT', 'PATCH', 'DELETE'].includes(method) && /^\/api\/(employees|documents)\/\d+$/.test(path);
      if (!affectsUsage) return;
      for (const group of usageWatchers.current.keys()) void refreshGroup(group, true);
    };
    window.addEventListener(API_MUTATION_COMMITTED_EVENT, onMutation);
    return () => window.removeEventListener(API_MUTATION_COMMITTED_EVENT, onMutation);
  }, [refreshGroup]);

  const referenceStatus = useCallback((group: number, name: string) =>
    usage[`${group}:${name}`] ?? 'unknown', [usage]);

  const saveAppChoice = useCallback(async (choice: AppChoice) => {
    const group = groupsCurrent.current.find(item => item.id === choice.groupId);
    if (!group) throw Error('Choice group is not loaded');

    const existing = current.current.find(item => item.id === choice.id);
    const input = {
      groupId: group.id,
      choiceCode: choice.code,
      choiceName: choice.name,
      notes: null,
      isActive: choice.isActive,
    };
    const saved = existing ? await AppChoiceService.update(Number(choice.id), input) : await AppChoiceService.create(input);
    if (!alive.current) return;
    // The write succeeded. Reflect the real server identity immediately; a read failure must not turn a committed create into a retryable create.
    const row = mapChoice(saved);
    const merged = [...current.current.filter(item => item.id !== row.id), row];
    current.current = merged;
    setChoices(merged);
    // Mark both groups before any await, including an in-flight full catalog read.
    const affected = new Set([row.groupId, ...(existing ? [existing.groupId] : [])]);
    await Promise.all([...affected].map(key => refreshGroup(key, true)));
  }, [refreshGroup]);

  const deleteAppChoice = useCallback(async (id: string) => {
    const existing = current.current.find(item => item.id === id);
    await AppChoiceService.remove(Number(id));
    if (!alive.current) return;
    const merged = current.current.filter(item => item.id !== id);
    current.current = merged;
    setChoices(merged);
    if (existing) await refreshGroup(existing.groupId, true);
    else await refreshChoices(); // Unknown group is an explicit compatibility recovery.
  }, [refreshChoices, refreshGroup]);

  return {
    appChoices,
    appChoiceGroups,
    loading,
    error,
    referenceStatus,
    isChoiceReferenced: (group, name) => referenceStatus(group, name) !== 'unused',
    options: (group, value = '', mode = 'name') =>
      optionsForGroup(appChoices, group, value, mode,
        choice => choice.labels?.[language] ?? translate((appChoiceGroups.find(group => group.id === choice.groupId)?.key ?? String(choice.groupId)) + '.' + choice.code, choice.name, undefined, 'choices')),
    labelsForGroup: (group, mode = 'id') => choiceLabelsForGroup(appChoices, group, mode,
      choice => choice.labels?.[language] ?? translate((appChoiceGroups.find(group => group.id === choice.groupId)?.key ?? String(choice.groupId)) + '.' + choice.code, choice.name, undefined, 'choices')),
    saveAppChoice,
    deleteAppChoice,
    refreshChoices,
    refreshGroup,
    watchGroupUsage,
    groupStatus: group => ({ loading: loading || Boolean(groupLoading[group]), error: groupErrors[group] || error }),
    // Browser JSON restore is intentionally retired; seed is a server operation.
    restoreAppChoices: () => false,
  };
}

const Context = createContext<ChoiceState | null>(null);

export function AppChoicesProvider({ children }: { children: ReactNode }) {
  const choices = useChoicesState();
  return <Context.Provider value={choices}>{children}</Context.Provider>;
}

export function useAppChoices() {
  const choices = useContext(Context);
  if (!choices) throw Error('AppChoicesProvider is required');
  return choices;
}
