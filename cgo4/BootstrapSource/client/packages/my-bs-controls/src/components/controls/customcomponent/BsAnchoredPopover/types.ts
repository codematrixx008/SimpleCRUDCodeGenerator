import type { CSSProperties, ReactNode, RefObject } from 'react';

export type BsAnchoredPopoverProps = {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  children: ReactNode;
  width?: number | string;
  maxHeight?: number | string;
  placement?: 'bottom-start' | 'bottom-end' | 'top-start' | 'top-end';
  className?: string;
  style?: CSSProperties;
  focusOnOpen?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
  returnFocus?: boolean;
  closeOnEscape?: boolean;
  closeOnOutsidePress?: boolean;
  showCloseButton?: boolean;
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
} & ({ ariaLabel: string; labelledBy?: never } | { labelledBy: string; ariaLabel?: never });
