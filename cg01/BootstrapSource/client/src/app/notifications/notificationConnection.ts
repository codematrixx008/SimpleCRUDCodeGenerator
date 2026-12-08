export type NotificationConnectionStatus = 'connecting' | 'live' | 'retrying' | 'exhausted';

interface Connection {
  start: () => Promise<void>;
  stop: () => Promise<void>;
}

const retrySchedule = [1_000, 2_000, 5_000, 10_000, 20_000, 30_000];

export function notificationRetryDelay(attempt: number, random = Math.random): number | undefined {
  const delay = retrySchedule[attempt];
  return delay === undefined ? undefined : Math.min(30_000, Math.round(delay * (0.75 + random() * 0.5)));
}

export function createNotificationConnection(
  prepare: (closed: () => void, retry: boolean) => Promise<Connection>,
  onStatus: (status: NotificationConnectionStatus) => void,
  onReady: () => void,
  onDisconnect: () => void,
  timers = {
    set: (callback: () => void, delay: number) => setTimeout(callback, delay),
    clear: (handle: ReturnType<typeof setTimeout>) => clearTimeout(handle),
  },
) {
  let active = true;
  let starting = false;
  let attempts = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let connection: Connection | undefined;
  let exhausted = false;

  function schedule() {
    if (!active || timer !== undefined) return;
    const delay = notificationRetryDelay(attempts++);
    exhausted = delay === undefined;
    onStatus(exhausted ? 'exhausted' : 'retrying');
    if (delay !== undefined) timer = timers.set(() => {
      timer = undefined;
      void start();
    }, delay);
  }

  async function start() {
    if (!active || starting || connection || exhausted) return;
    starting = true;
    let next: Connection | undefined;
    try {
      next = await prepare(() => {
        if (!active || !next || connection !== next) return;
        connection = undefined;
        onDisconnect();
        schedule();
      }, attempts > 0);
      if (!active) {
        await next.stop();
        return;
      }
      connection = next;
      await next.start();
      if (active && connection === next) {
        attempts = 0;
        onStatus('live');
        onReady();
      }
    } catch {
      if (connection === next) connection = undefined;
      if (next) void next.stop().catch(() => {});
      schedule();
    } finally {
      starting = false;
    }
  }

  return {
    start,
    resume() {
      if (!active || !exhausted) return;
      exhausted = false;
      // Keep the first recovery request on a fresh antiforgery token.
      attempts = 1;
      onStatus('connecting');
      void start();
    },
    stop() {
      active = false;
      if (timer !== undefined) timers.clear(timer);
      if (connection) void connection.stop().catch(() => {});
      connection = undefined;
    },
  };
}
