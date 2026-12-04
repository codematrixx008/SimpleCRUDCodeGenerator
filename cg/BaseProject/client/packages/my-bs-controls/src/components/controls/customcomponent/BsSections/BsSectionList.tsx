import type { BsSectionShellProps } from './BsSectionShell';
import { BsSectionShell } from './BsSectionShell';

/** Any list/grid body; repository and CRUD remain with the calling business module. */
export type BsSectionListProps = Omit<BsSectionShellProps, 'variant'>;
export function BsSectionList(props: BsSectionListProps) {
  return <BsSectionShell {...props} variant="list" />;
}
