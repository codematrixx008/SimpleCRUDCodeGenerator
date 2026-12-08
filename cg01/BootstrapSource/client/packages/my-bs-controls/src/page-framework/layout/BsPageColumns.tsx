import type { CSSProperties, ReactNode } from 'react';
import './BsPageColumns.css';

/** Width in twelfths of a row, like Bootstrap's col-1 through col-12. */
export type BsPageColumnSpan = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export interface BsPageColumnsProps {
  children: ReactNode;
  className?: string;
  /** "grid" uses twelve tracks; legacy "existing" and "two-column" remain unchanged. */
  layout?: 'existing' | 'two-column' | 'grid';
  gap?: string;
  /** Opt-in: stack spans below 460px of available container width. */
  responsive?: 'viewport' | 'container';
  /** Allow full-width columns to use a paired-column label budget. */
  pairedLabels?: boolean;
  /** Legacy two-column options (not used by "grid"). */
  ratio?: 'equal' | '60:40' | '40:60';
  collapseAt?: 'tablet' | 'mobile' | 'never';
}

/** Page-level layout only: no labels, input styles, or scroll ownership. */
export function BsPageColumns({ children, className = '', layout = 'two-column', gap, ratio = 'equal', collapseAt = 'tablet', responsive = 'viewport', pairedLabels = false }: BsPageColumnsProps) {
  const classes = [layout !== 'existing' ? 'bs-page-columns' : '', layout === 'grid' ? 'bs-page-columns--grid' : '', className].filter(Boolean).join(' ');
  return <div
    className={classes || undefined}
    data-bs-page-responsive={layout === 'grid' && responsive === 'container' ? 'container' : undefined}
    data-bs-paired-labels={pairedLabels || undefined}
    data-bs-page-ratio={layout === 'two-column' ? ratio : undefined}
    data-bs-page-collapse={layout === 'two-column' ? collapseAt : undefined}
    style={gap && layout !== 'existing' ? { '--bs-page-columns-gap': gap } as CSSProperties : undefined}
  >{children}</div>;
}

export interface BsPageColumnProps {
  children: ReactNode;
  className?: string;
  /** Default is 12/12, i.e. a full row, in layout="grid". */
  span?: BsPageColumnSpan;
  /** Opt in to a paired label budget for a full-width field group. */
  pairedLabel?: boolean;
  /** Minimum viewport 576px (Bootstrap-compatible). */
  sm?: BsPageColumnSpan;
  /** Minimum viewport 768px. */
  md?: BsPageColumnSpan;
  /** Minimum viewport 992px. */
  lg?: BsPageColumnSpan;
  /** Minimum viewport 1200px. */
  xl?: BsPageColumnSpan;
}

/** One div; responsive widths work only inside a "grid" parent. */
export function BsPageColumn({ children, className = '', span = 12, sm, md, lg, xl, pairedLabel = false }: BsPageColumnProps) {
  // Resolve all breakpoints here, so nested columns cannot inherit an outer column's CSS variables.
  const columnStyle = {
    '--bs-page-column-base': span,
    '--bs-page-column-sm': sm ?? span,
    '--bs-page-column-md': md ?? sm ?? span,
    '--bs-page-column-lg': lg ?? md ?? sm ?? span,
    '--bs-page-column-xl': xl ?? lg ?? md ?? sm ?? span,
  } as CSSProperties;
  return <div className={['bs-page-column', className].filter(Boolean).join(' ')} data-bs-paired-label={pairedLabel || undefined} style={columnStyle}>{children}</div>;
}
