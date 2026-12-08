import { BsFieldScope, BsPageColumn, BsPageColumns } from 'my-bs-controls';
import type { LogDetail } from '../model/ApplicationLogModel';
import { LogInformationSection } from '../sections/LogInformationSection';
import { RelatedApiRequestSection } from '../sections/RelatedApiRequestSection';

export function ApplicationLogDetailForm({ detail }: { detail: LogDetail }) {
  return (
    <BsFieldScope controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <LogInformationSection log={detail.log} />
        </BsPageColumn>
        <BsPageColumn xl={6}>
          <RelatedApiRequestSection detail={detail} />
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
