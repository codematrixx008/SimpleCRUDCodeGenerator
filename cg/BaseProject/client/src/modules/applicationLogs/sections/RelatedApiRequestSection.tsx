import {
  BsPageColumn,
  BsPageColumns,
  BsFieldScope,
  BsFieldWrapper,
  BsInputControl,
  BsSectionForm,
  BsStatusIndicator,
  useBsFormatValue,
  useBsMessages,
} from 'my-bs-controls';
import { LOG_REQUEST_SCHEMA } from '../config/applicationLog.schema';
import { logHttpTone } from '../config/logBadgeTone';
import type { LogDetail } from '../model/ApplicationLogModel';

export function RelatedApiRequestSection({ detail }: { detail: LogDetail }) {
  const t = useBsMessages();
  const { formatConfig } = useBsFormatValue();
  const row = detail.relatedApiRequest;

  return (
    <BsSectionForm
      appSectionId={200202}
      sectionId="application-log-api-request"
      title={t('RelatedApiRequest', 'Related API Request')}
      bodyClassName="app-section-fields"
      defaultOpen
      collapsible
      keepMounted
    >
      <BsPageColumns layout="grid" responsive="container">
        <BsPageColumn span={12}>
          <BsFieldScope schema={LOG_REQUEST_SCHEMA}>
            <BsInputControl
              fieldName="httpMethod"
              label={t('HttpMethod', 'HTTP Method')}
              value={row?.httpMethod ?? '—'}
              readOnly
              clearable={false}
            />
            <BsInputControl
              fieldName="route"
              label={t('Route', 'Route')}
              value={row?.route ?? '—'}
              readOnly
              clearable={false}
            />
            {row?.statusCode != null ? (
              <BsFieldWrapper fieldName="statusCode" label={t('HttpStatus', 'HTTP Status')}>
                <BsStatusIndicator
                  controlType="STS"
                  label={`HTTP ${row.statusCode}`}
                  tone={logHttpTone(row.statusCode)}
                />
              </BsFieldWrapper>
            ) : (
              <BsInputControl
                fieldName="statusCode"
                label={t('HttpStatus', 'HTTP Status')}
                value="—"
                readOnly
                clearable={false}
              />
            )}
            <BsInputControl
              fieldName="durationMs"
              label={t('DurationMs', 'Duration (ms)')}
              value={row?.durationMs == null ? '—' : new Intl.NumberFormat(formatConfig.locale).format(row.durationMs)}
              readOnly
              clearable={false}
            />
            <BsInputControl
              fieldName="outcome"
              label={t('Outcome', 'Outcome')}
              value={row?.outcome == null ? '—' : t(row.outcome, row.outcome)}
              readOnly
              clearable={false}
            />
            <BsInputControl
              fieldName="relatedLogId"
              label={t('LogId', 'Log ID')}
              value={row?.id ?? '—'}
              readOnly
              clearable={false}
            />
          </BsFieldScope>
        </BsPageColumn>
      </BsPageColumns>
    </BsSectionForm>
  );
}
