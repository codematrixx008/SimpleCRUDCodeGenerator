import type { SectionType } from '../../types/model';

interface SectionTypeIconProps {
  type?: SectionType | null;
  size?: number;
  className?: string;
}

/**
 * Small glyph that distinguishes a list section from a detail section.
 * List = stacked rows, Detail = a card with a header and fields.
 */
export default function SectionTypeIcon({
  type = 'List',
  size = 12,
  className,
}: SectionTypeIconProps) {
  const resolved = type === 'Detail' ? 'Detail' : 'List';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={'section-type-icon ' + resolved.toLowerCase() + (className ? ' ' + className : '')}
      aria-hidden="true"
    >
      {resolved === 'List' ? (
        <>
          <path d="M2 3.5h12" />
          <path d="M2 8h12" />
          <path d="M2 12.5h12" />
          <circle cx="4.2" cy="3.5" r="0.6" fill="currentColor" stroke="none" />
          <circle cx="4.2" cy="8" r="0.6" fill="currentColor" stroke="none" />
          <circle cx="4.2" cy="12.5" r="0.6" fill="currentColor" stroke="none" />
        </>
      ) : (
        <>
          <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="1.6" />
          <path d="M2.2 5.6h11.6" />
          <path d="M4.6 8.3h3" />
          <path d="M4.6 11h6.8" />
        </>
      )}
    </svg>
  );
}
