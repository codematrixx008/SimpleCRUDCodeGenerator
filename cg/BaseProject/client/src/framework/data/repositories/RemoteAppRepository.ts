import { collectionByKey, registeredCollections } from '../../registry/moduleRegistry';
import type { StoreState } from '../appData.types';
import type { AppStore } from '../../state/store';
import { appApi } from '../api/appApi';
import { isCompleteEmployee, type EmployeePatch, type VersionedEmployee } from '../api/contracts';

/** Canonical records stay in RTK Query. This class owns only pending write drafts/jobs. */
export class RemoteAppRepository {
  readonly remote = true;
  private listeners = new Set<() => void>();
  private version = 0;
  private drafts = new Map<string, EmployeePatch>();
  private chains = new Map<string, Promise<unknown>>();
  private jobs = new Set<Promise<unknown>>();
  private failures = new Map<string, { error: unknown; expectedVersion?: string }>();
  private deleted = new Set<string>();
  private moduleDraft: StoreState['modules'] | null = null;
  private moduleJob: Promise<unknown> = Promise.resolve();
  lastError = '';
  constructor(
    readonly store: AppStore,
    readonly scopeKey: string,
  ) {}
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  snapshot = () => this.version;
  private emit() {
    this.version++;
    this.listeners.forEach((listener) => listener());
  }
  private fail(id: string, error: unknown, expectedVersion?: string) {
    this.failures.set(id, { error, expectedVersion });
    this.lastError = `Save failed; pending changes were preserved. ${String((error as { status?: unknown })?.status ?? error)}`;
    this.emit();
  }
  get cachedEmployees(): VersionedEmployee[] {
    const entries = Object.values(this.store.getState().appApi.queries) as Array<
      { originalArgs?: unknown; data?: unknown } | undefined
    >;
    return entries.flatMap((entry) => {
      const args = entry?.originalArgs as { scopeKey?: string } | undefined;
      const data = entry?.data;
      return args?.scopeKey === this.scopeKey &&
        isCompleteEmployee(data) &&
        !this.deleted.has(data.id)
        ? [data]
        : [];
    });
  }
  getEmployee(id: string): VersionedEmployee | undefined {
    if (this.deleted.has(id)) return undefined;
    return appApi.endpoints.getEmployeeDetail.select({ id, scopeKey: this.scopeKey })(
      this.store.getState(),
    ).data;
  }
  view(): StoreState {
    const employees = [...new Map(this.cachedEmployees.map((row) => [row.id, row])).values()].map(
      (row) => {
        const patch = this.drafts.get(row.id);
        return patch ? { ...row, ...patch, fields: { ...row.fields, ...patch.fields } } : row;
      },
    );
    const cached = {
      ...(appApi.endpoints.getModules.select(this.scopeKey)(this.store.getState()).data ?? {}),
    };
    for (const collection of registeredCollections) {
      const rows = appApi.endpoints.getCollection.select({
        scopeKey: this.scopeKey,
        moduleId: collection.id,
      })(this.store.getState()).data;
      if (rows) cached[collection.key] = rows;
    }
    const modules = this.moduleDraft ?? cached;
    return { employees, modules, contextLinks: appApi.endpoints.getContextLinks.select(this.scopeKey)(this.store.getState()).data ?? {} };
  }
  async ensureEmployee(id: string): Promise<VersionedEmployee> {
    if (this.deleted.has(id)) throw Error('Employee was deleted');
    const request = this.store.dispatch(
      appApi.endpoints.getEmployeeDetail.initiate(
        { id, scopeKey: this.scopeKey },
        { subscribe: false },
      ),
    );
    try {
      return await request.unwrap();
    } finally {
      request.unsubscribe();
    }
  }
  private track<T>(promise: Promise<T>): Promise<T> {
    this.jobs.add(promise);
    this.emit();
    void promise
      .finally(() => {
        this.jobs.delete(promise);
        this.emit();
      })
      .catch(() => undefined);
    return promise;
  }
  get dirty(): boolean {
    return (
      this.jobs.size > 0 ||
      this.failures.size > 0 ||
      this.drafts.size > 0 ||
      this.moduleDraft !== null
    );
  }
  async saveFields(id: string, fields: Record<string, string>, expectedVersion?: string) {
    // Staged form drafts belong to the form session; do not register a second dirty overlay for them.
    const current = await this.ensureEmployee(id);
    const saved = await this.store
      .dispatch(
        appApi.endpoints.updateEmployee.initiate({
          id,
          scopeKey: this.scopeKey,
          expectedVersion: expectedVersion ?? current.recordVersion,
          changes: { fields },
        }),
      )
      .unwrap();
    return { ok: true, revision: saved.recordVersion };
  }
  patch(
    id: string,
    changes: EmployeePatch,
    expectedVersion?: string,
  ): Promise<{ ok: boolean; revision: string }> {
    const old = this.drafts.get(id) ?? {};
    const draft = { ...old, ...changes };
    if (old.fields || changes.fields) draft.fields = { ...old.fields, ...changes.fields };
    this.drafts.set(id, draft);
    this.emit();
    const previous = this.chains.get(id) ?? Promise.resolve();
    const job = previous
      .catch(() => undefined)
      .then(async () => {
        if (this.failures.has(id)) throw this.failures.get(id)!.error;
        const current = await this.ensureEmployee(id);
        const baseVersion = expectedVersion ?? current.recordVersion;
        try {
          const saved = await this.store
            .dispatch(
              appApi.endpoints.updateEmployee.initiate({
                id,
                scopeKey: this.scopeKey,
                expectedVersion: baseVersion,
                changes,
              }),
            )
            .unwrap();
          const remaining = { ...this.drafts.get(id) };
          if (changes.fields) {
            const fields = { ...remaining.fields };
            for (const [key, value] of Object.entries(changes.fields))
              if (fields[key] === value) delete fields[key];
            if (Object.keys(fields).length) remaining.fields = fields;
            else delete remaining.fields;
          }
          for (const key of ['phones', 'emails', 'addresses', 'household', 'gridDemo'] as const)
            if (key in changes && JSON.stringify(remaining[key]) === JSON.stringify(changes[key]))
              delete remaining[key];
          if (Object.keys(remaining).length) this.drafts.set(id, remaining);
          else this.drafts.delete(id);
          this.emit();
          return { ok: true, revision: saved.recordVersion };
        } catch (error) {
          this.fail(id, error, baseVersion);
          throw error;
        }
      });
    this.chains.set(id, job);
    return this.track(job);
  }
  async create(employee: EmployeePatch): Promise<VersionedEmployee> {
    return this.track(
      this.store
        .dispatch(appApi.endpoints.createEmployee.initiate({ scopeKey: this.scopeKey, employee }))
        .unwrap(),
    );
  }
  /** A modal owns these drafts; failed modal Save must not create a second dirty buffer. */
  async commitEmployee(
    id: string,
    mutate: (employee: VersionedEmployee) => VersionedEmployee,
    expectedVersion?: string,
  ): Promise<boolean> {
    if (this.dirty && !(await this.flush()))
      throw Error('Resolve pending writes before saving this editor.');
    const current = await this.ensureEmployee(id),
      next = mutate(current);
    const changes: EmployeePatch = {};
    const fields = Object.fromEntries(
      Object.keys(next.fields)
        .filter((key) => current.fields[key] !== next.fields[key])
        .map((key) => [key, next.fields[key]]),
    );
    if (Object.keys(fields).length) changes.fields = fields;
    for (const key of ['phones', 'emails', 'addresses', 'household', 'gridDemo'] as const)
      if (JSON.stringify(current[key]) !== JSON.stringify(next[key]))
        (changes as Record<string, unknown>)[key] = next[key];
    if (!Object.keys(changes).length) return true;
    await this.store
      .dispatch(
        appApi.endpoints.updateEmployee.initiate({
          id,
          scopeKey: this.scopeKey,
          expectedVersion: expectedVersion ?? current.recordVersion,
          changes,
        }),
      )
      .unwrap();
    return true;
  }
  async commitState(
    update: StoreState | ((before: StoreState) => StoreState),
    expected: Record<string, string | undefined> = {},
  ): Promise<boolean> {
    if (this.dirty && !(await this.flush()))
      throw Error('Resolve pending writes before saving this editor.');
    const before = this.view(),
      after = typeof update === 'function' ? update(before) : update;
    for (const next of after.employees) {
      const old = before.employees.find((row) => row.id === next.id);
      if (old && JSON.stringify(old) !== JSON.stringify(next))
        await this.commitEmployee(
          next.id,
          () => next as VersionedEmployee,
          expected[next.id] ?? old.recordVersion,
        );
    }
    if (JSON.stringify(before.modules) !== JSON.stringify(after.modules)) {
      await this.persistCollections(after.modules);
    }
    return true;
  }
  async deleteEmployees(ids: string[]): Promise<void> {
    await this.track(
      this.store
        .dispatch(appApi.endpoints.deleteEmployees.initiate({ scopeKey: this.scopeKey, ids }))
        .unwrap(),
    );
    ids.forEach((id) => {
      this.deleted.add(id);
      this.drafts.delete(id);
      this.failures.delete(id);
    });
    this.emit();
  }
  private async persistCollections(modules: StoreState['modules']) {
    for (const [key, rows] of Object.entries(modules)) {
      const collection = collectionByKey(key);
      if (!collection) throw new Error(`Unregistered collection: ${key}`);
      const args = { scopeKey: this.scopeKey, moduleId: collection.id };
      const cached = appApi.endpoints.getCollection.select(args)(this.store.getState()).data;
      if (JSON.stringify(cached) === JSON.stringify(rows)) continue;
      const saved = await this.store
        .dispatch(appApi.endpoints.saveCollection.initiate({ ...args, rows }))
        .unwrap();
      await this.store.dispatch(appApi.util.upsertQueryData('getCollection', args, saved));
    }
    return modules;
  }
  private saveModules(modules: StoreState['modules']): Promise<boolean> {
    this.moduleDraft = modules;
    this.emit();
    const job = this.moduleJob
      .catch(() => undefined)
      .then(async () => {
        if (this.failures.has('__modules__')) throw this.failures.get('__modules__')!.error;
        try {
          await this.persistCollections(modules);
          if (this.moduleDraft === modules) this.moduleDraft = null;
          this.emit();
          return true;
        } catch (error) {
          this.fail('__modules__', error);
          throw error;
        }
      });
    this.moduleJob = job;
    return this.track(job);
  }
  async setState(update: StoreState | ((before: StoreState) => StoreState)): Promise<boolean> {
    const before = this.view(),
      after = typeof update === 'function' ? update(before) : update;
    const tasks: Promise<unknown>[] = [];
    for (const candidate of after.employees) {
      const old = before.employees.find((row) => row.id === candidate.id);
      if (!old) throw Error('Use the create operation to obtain the server-generated record ID');
      const patch: EmployeePatch = {};
      const fields = Object.fromEntries(
        [...new Set([...Object.keys(old.fields), ...Object.keys(candidate.fields)])]
          .filter((key) => (old.fields[key] ?? '') !== (candidate.fields[key] ?? ''))
          .map((key) => [key, candidate.fields[key] ?? '']),
      );
      if (Object.keys(fields).length) patch.fields = fields;
      for (const key of ['phones', 'emails', 'addresses', 'household', 'gridDemo'] as const)
        if (JSON.stringify(old[key]) !== JSON.stringify(candidate[key]))
          (patch as Record<string, unknown>)[key] = candidate[key];
      if (Object.keys(patch).length) tasks.push(this.patch(candidate.id, patch));
    }
    const removed = before.employees
      .filter((row) => !after.employees.some((candidate) => candidate.id === row.id))
      .map((row) => row.id);
    if (removed.length) tasks.push(this.deleteEmployees(removed));
    if (JSON.stringify(before.modules) !== JSON.stringify(after.modules))
      tasks.push(this.saveModules(after.modules));
    try {
      await Promise.all(tasks);
      return true;
    } catch {
      return false;
    }
  }
  async flush(): Promise<boolean> {
    if (this.jobs.size) {
      await Promise.allSettled([...this.jobs]);
      return !this.dirty;
    }
    const failed = [...this.failures];
    this.failures.clear();
    this.lastError = '';
    try {
      for (const [id, failure] of failed) {
        if (id === '__modules__' && this.moduleDraft) await this.saveModules(this.moduleDraft);
        else if (this.drafts.has(id))
          await this.patch(id, this.drafts.get(id)!, failure.expectedVersion);
      }
      return !this.dirty;
    } catch {
      return false;
    }
  }
  async discard(): Promise<boolean> {
    if (this.jobs.size) return false;
    const ids = [...this.drafts.keys()];
    this.drafts.clear();
    this.failures.clear();
    this.moduleDraft = null;
    this.lastError = '';
    this.emit();
    await Promise.all(
      ids.map((id) =>
        this.store
          .dispatch(
            appApi.endpoints.getEmployeeDetail.initiate(
              { id, scopeKey: this.scopeKey },
              { subscribe: false, forceRefetch: true },
            ),
          )
          .unwrap()
          .catch(() => undefined),
      ),
    );
    return true;
  }
}
