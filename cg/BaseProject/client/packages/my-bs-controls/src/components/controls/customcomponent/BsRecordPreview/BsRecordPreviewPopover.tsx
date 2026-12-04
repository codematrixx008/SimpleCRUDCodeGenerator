import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { useId, useRef } from 'react';
import { X } from 'lucide-react';
import { BsAnchoredPopover } from '../BsAnchoredPopover';
import type { BsRecordPreviewPopoverProps } from './types';
import { BsRecordPreviewContent } from './BsRecordPreviewContent';
import './BsRecordPreview.css';
/** Legacy preview surface: default content and public props remain supported. */
export function BsRecordPreviewPopover(props: BsRecordPreviewPopoverProps) {
  const uiText = useBsMessages();
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  return <BsAnchoredPopover open={props.open} anchorEl={props.anchorEl} onClose={props.onClose}
    labelledBy={titleId} showCloseButton={false} focusOnOpen={props.focusOnOpen} initialFocusRef={closeRef}
    className="bs-record-preview" onPointerEnter={props.onPointerEnter} onPointerLeave={props.onPointerLeave}>
    <header><h2 id={titleId}>{props.data?.title ?? 'Record preview'}</h2><button ref={closeRef} type="button" aria-label={uiText("ClosePreview", "Close preview")} onClick={props.onClose}><X size={16} aria-hidden="true"/></button></header>
    <div className="bs-record-preview-body"><BsRecordPreviewContent {...props}/></div>
  </BsAnchoredPopover>;
}
