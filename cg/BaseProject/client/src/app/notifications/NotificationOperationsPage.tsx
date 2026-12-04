import { useEffect, useMemo, useState } from 'react';
import { BsButtonControl, useBsMessages } from 'my-bs-controls';
import { getNotificationAccountData } from './notificationApi';
import { BsDataGrid, type BsEnterpriseColumnConfig } from 'my-bs-controls/enterprise-grid';
import { useNotificationLabels } from './notificationLabels';
import './AppNotificationBell.css';

interface WorkCount {
  eventType: string;
  status: string;
  count: number;
  oldestDueSeconds: number;
  retried: number;
}

interface OperationsStatus {
  viewerUserId: number;
  work: WorkCount[];
  failed: { workId: number; eventId: string; eventType: string; attempts: number }[];
  schedule: { dueRecipients: number; oldestDueSeconds: number };
  connections: number;
  alerts: { channel: string; metric: string; value: number; threshold: number }[];
}

export function NotificationOperationsPage() {
  const text = useBsMessages();
  const label = useNotificationLabels();
  const columns = useMemo<BsEnterpriseColumnConfig[]>(() => [
    { id: "eventType", field: "eventType", headerName: text("NotificationOpsChannel", "Channel"), width: 190, displayValueLabel: label },
    { id: "status", field: "status", headerName: text("NotificationOpsStatus", "Status"), width: 120, displayValueLabel: label },
    { id: "count", field: "count", headerName: text("NotificationOpsCount", "Jobs"), dataType: "integer", width: 100 },
    { id: "oldestDueSeconds", field: "oldestDueSeconds", headerName: text("NotificationOpsAge", "Oldest due (seconds)"), dataType: "integer", width: 180 },
    { id: "retried", field: "retried", headerName: text("NotificationOpsRetries", "Retried"), dataType: "integer", width: 100 },
  ], [text, label]);
  const [snapshot, setSnapshot] = useState<OperationsStatus>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    void getNotificationAccountData<OperationsStatus>('/notifications/operations',
      AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)])).then(next => {
      if (!controller.signal.aborted) setSnapshot(next);
    }).catch(() => {
      if (!controller.signal.aborted) { setError(true); setSnapshot(undefined); }
    });
    return () => controller.abort();
  }, [revision]);

  return <section className="app-notification-operations">
    <h1>{text('NotificationOperations', 'Notification operations')}</h1>
    <BsButtonControl variant="secondary" type="button" className="btn btn-outline-primary" onClick={() => setRevision(value => value + 1)}>
      {text('NotificationOpsRefresh', 'Refresh queue status')}</BsButtonControl>
    {error && <p role="alert">{text('NotificationOpsUnavailable', 'Queue status is unavailable for this account or connection.')}</p>}
    {!snapshot && !error && <p role="status">{text('NotificationLoading', 'Loading notifications…')}</p>}
    {snapshot && <>
      <p>{text('NotificationOpsStats', '{{connections}} local connections, {{due}} due schedule rows.', {
        connections: snapshot.connections, due: snapshot.schedule.dueRecipients,
      })}</p>
      <h2>{text('NotificationOpsAlerts', 'Threshold alerts')}</h2>
      {snapshot.alerts.length ? <ul>
        {snapshot.alerts.map(alert => <li key={`${alert.channel}/${alert.metric}`}>
          {label(alert.channel)} · {label(alert.metric)} · {alert.value} / {alert.threshold}
        </li>)}
      </ul> : <p>{text('NotificationOpsNoAlerts', 'No thresholds exceeded.')}</p>}
      <h2>{text('NotificationOpsWork', 'Queue totals by channel and status')}</h2>
      <BsDataGrid mode="list" fillViewport={false} columns={columns}
        rows={snapshot.work.map(row => ({ ...row, id: `${row.eventType}/${row.status}` }))}
        config={{ mode: 'client-pagination', readOnly: true, showToolbar: false, pageSize: 25,
          features: { editing: false, importing: false, exporting: false, printing: false, rowContextMenu: false } }} />
      <h2>{text('NotificationOpsFailed', 'Recent failed jobs')}</h2>
      <ul>{snapshot.failed.map(row => <li key={row.workId}>
        #{row.workId} · {label(row.eventType)} · {row.eventId} · {text('NotificationOpsAttempts', '{{count}} attempts', { count: row.attempts })}
      </li>)}</ul>
    </>}
  </section>;
}
