import {
  BsPageColumn,
  BsPageColumns,
  BsFieldScope,
  BsInputControl,
  BsSectionForm,
  BsStatusIndicator,
  BsTextAreaControl,
  useBsFormatValue,
  useBsMessages,
} from 'my-bs-controls';
import { LOG_INFORMATION_SCHEMA } from '../config/applicationLog.schema';
import { logLevelTone } from '../config/logBadgeTone';
import type { LogRecord } from '../model/ApplicationLogModel';
import { formatLogContext } from './LogExceptionSection';

export function LogInformationSection({ log }: { log: LogRecord }) {
  const t = useBsMessages();
  const { formatTemporal, formatConfig } = useBsFormatValue();
  const zone = formatConfig.temporalFormats?.timeZone ?? 'UTC';
  const rows = [
    ['id', t('LogId', 'Log ID'), log.id],
    ['eventId', t('EventId', 'Event ID'), log.eventId],
    [
      'localTime',
      t('LogTime', 'Created At'),
      formatTemporal('datetime', log.createdUtc, undefined, { timeZone: zone }, 'instant', true),
    ],
    ['createdUtc', t('LogsUtcTime', 'UTC time'), log.createdUtc],
    ['application', t('Application', 'Application'), log.application],
    ['eventKind', t('EventKind', 'Event kind'), log.eventKind],
    ['severity', t('Severity', 'Severity'), log.severity],
    ['module', t('Module', 'Module'), log.module],
    ['source', t('LogSource', 'Source'), log.source],
    ['userId', t('UserId', 'User ID'), log.userId],
    ['requestId', t('RequestId', 'Request ID'), log.requestId],
  ] as const;

  return (
    <BsSectionForm
      appSectionId={200201}
      sectionId="application-log-information"
      title={t('LogInformation', 'Log Information')}
      bodyClassName="app-section-fields"
      defaultOpen
      collapsible
      keepMounted
    >
      <BsPageColumns layout="grid" responsive="container">
        <BsPageColumn span={12}>
          <BsStatusIndicator
            controlType="STS"
            label={t(log.logType, log.logType)}
            tone={logLevelTone(log.logType)}
          />
          <BsFieldScope schema={LOG_INFORMATION_SCHEMA}>
            {rows.map(([field, label, value]) => (
              <BsInputControl
                key={field}
                fieldName={field}
                label={label}
                value={String(value ?? '—')}
                readOnly
                clearable={false}
              />
            ))}
            <BsTextAreaControl
              fieldName="message"
              label={t('LogMessage', 'Message')}
              value={log.message ?? '—'}
              readOnly
              clearable={false}
              rows={4}
            />
            <BsTextAreaControl
              fieldName="exception"
              label={t('SavedException', 'Saved exception')}
              value={log.exception ?? '—'}
              readOnly
              clearable={false}
              rows={6}
            />
            <BsTextAreaControl
              fieldName="otherInfo"
              label={t('SavedContext', 'Saved context')}
              value={formatLogContext(log.otherInfo)}
              readOnly
              clearable={false}
              rows={6}
            />
            {(log.exceptionTruncated || log.contextTruncated) && (
              <div role="status">{t('LogContentTruncated', 'Long saved content is truncated to the viewer limit.')}</div>
            )}
          </BsFieldScope>
        </BsPageColumn>
      </BsPageColumns>
    </BsSectionForm>
  );
}
