import type { BsSectionShellProps } from './BsSectionShell';
import { BsSectionShell } from './BsSectionShell';

/** Form presentation only. The owning Details page manages its draft, validation and Save. */
export type BsSectionFormProps = Omit<BsSectionShellProps, 'variant'>;
export function BsSectionForm(props: BsSectionFormProps) {
  return <BsSectionShell {...props} variant="form" />;
}
