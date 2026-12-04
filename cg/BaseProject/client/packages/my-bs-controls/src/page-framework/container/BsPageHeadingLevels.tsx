import { useBsMessages } from '../../localization/BsMessagesProvider';
import type { BsPageHeading } from 'my-bs-controls';

/** Presentation receives the page-owned model; tab identity is resolved upstream by IDs. */
export function BsPageHeadingLevels({ levels }: { levels: BsPageHeading[] }) {
  const uiText = useBsMessages();
  return <div className="page-heading-levels" aria-label={uiText("CurrentTabAndRecordContext", "Current tab and record context")}>
    {levels.map((level, index) => index === 0
      ? <h1 className="page-heading-level" key={`${level.tab}:${level.recordId || 'list'}`} title={`${level.tab} : ${level.value}`}>{level.tab} : {level.value}</h1>
      : <h2 className="page-heading-level page-heading-level--nested" key={`${level.tab}:${level.recordId || 'list'}`} title={`${level.tab} : ${level.value}`}>{level.tab} : {level.value}</h2>)}
  </div>;
}
