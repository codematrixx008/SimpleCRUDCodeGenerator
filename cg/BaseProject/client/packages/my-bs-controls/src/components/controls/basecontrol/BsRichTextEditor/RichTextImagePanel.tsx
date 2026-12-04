import { BS_INTERNAL_AUTO_COMPLETE } from '../BsCommon/BsAutoComplete';
import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { safeImageUrl } from './richTextImages';
import type { useRichTextUpload } from './useRichTextUpload';

export function RichTextImagePanel({ editor, run, upload, urls, uploadEnabled, close }: {
  editor: Editor; run: (action: (editor: Editor) => void) => void; upload: ReturnType<typeof useRichTextUpload>;
  urls: boolean; uploadEnabled: boolean; close: () => void;
}) {
  const completion = useRef(upload.completed);
  useEffect(() => {
    if (completion.current !== upload.completed) { completion.current = upload.completed; close(); editor.commands.focus(); }
  }, [upload.completed, close, editor]);
  const existing = editor.getAttributes('image');
  const [src, setSrc] = useState(existing.src ?? '');
  const [alt, setAlt] = useState(existing.alt ?? '');
  const [caption, setCaption] = useState(existing.caption ?? '');
  const [width, setWidth] = useState(existing.width ?? '');
  const [align, setAlign] = useState(existing.align ?? 'left');
  const [error, setError] = useState('');
  return <div className="bs-rte-link-panel" role="group" aria-label="Image tools">
    {urls && <div className="bs-rte-tool-group">
      <label>Image URL <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={src} onChange={e => setSrc(e.target.value)} /></label>
      <label>Alternative text <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={alt} onChange={e => setAlt(e.target.value)} /></label>
      <label>Caption <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={caption} onChange={e => setCaption(e.target.value)} /></label>
      <label>Width <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} type="number" min={32} max={2000} value={width} onChange={e => setWidth(e.target.value)} /></label>
      <label>Alignment <select autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={align} onChange={e => setAlign(e.target.value)}><option>left</option><option>center</option><option>right</option></select></label>
      <button type="button" onClick={() => {
        const url = safeImageUrl(src);
        const pixels = width ? Number(width) : null;
        if (!url || (pixels !== null && (!Number.isInteger(pixels) || pixels < 32 || pixels > 2000))) { setError('Enter an HTTP(S) image URL and a valid width.'); return; }
        setError('');
        const attrs = { src: url, alt, caption, align, width: pixels };
        run(e => {
          const chain = e.chain().focus();
          const inserted = (existing.src && e.isActive('image') ? chain.updateAttributes('image', attrs) : chain.insertContent({ type: 'image', attrs })).run();
          if (inserted) close(); else setError('The image could not be inserted at this position.');
        });
      }}>{existing.src ? 'Update image' : 'Insert image'}</button>
    </div>}
    {uploadEnabled ? <label>Upload image <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" disabled={upload.busy} onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (file) void upload.start(file);
    }} /></label> : <span>Image upload is unavailable.</span>}
    {error && <div role="alert">{error}</div>}
    {upload.message && <div role="status">{upload.message}</div>}
    {upload.busy ? <button type="button" onClick={upload.cancel}>Cancel upload</button> : upload.retry && <button type="button" onClick={upload.retry}>Retry upload</button>}
  </div>;
}
