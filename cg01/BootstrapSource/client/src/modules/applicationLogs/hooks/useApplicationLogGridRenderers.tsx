import { useMemo } from 'react';
import { BsStatusIndicator, useBsMessages } from 'my-bs-controls';
import type { BsEnterpriseCellRenderer, BsEnterpriseGridRow } from 'my-bs-controls/enterprise-grid';
import { logLevelTone, logHttpTone } from '../config/logBadgeTone';

export function useApplicationLogGridRenderers() {
  const t = useBsMessages();
  return useMemo<Record<string, BsEnterpriseCellRenderer<BsEnterpriseGridRow>>>(
    () => ({
      logLevel: ({ value }) => (
        <BsStatusIndicator
          controlType="STS"
          label={t(String(value), String(value ?? '—'))}
          tone={logLevelTone(value)}
        />
      ),
      logHttp: ({ value }) =>
        value == null ? (
          '—'
        ) : (
          <BsStatusIndicator controlType="STS" label={String(value)} tone={logHttpTone(value)} />
        ),
      logEvent: ({ value }) => (
        <BsStatusIndicator controlType="STS" label={String(value ?? '—')} tone="neutral" />
      ),
      logOutcome: ({ value }) => (
        <BsStatusIndicator
          controlType="STS"
          label={t(String(value), String(value ?? '—'))}
          tone={value === 'Failed' ? 'danger' : value === 'Succeeded' ? 'success' : 'neutral'}
        />
      ),
    }),
    [t],
  );
}
