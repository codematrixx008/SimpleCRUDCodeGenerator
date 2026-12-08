import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { Editor, EditorEvents } from '@tiptap/core';
import type { BsRichTextEditorProps } from './BsRichTextEditor.types';
import { safeImageUrl } from './richTextImages';

export function useRichTextUpload(editor: Editor | null, latest: MutableRefObject<BsRichTextEditorProps>, locked: boolean) {
  const pending = useRef<AbortController | undefined>(undefined);
  const retryFile = useRef<File | undefined>(undefined);
  const [completed, setCompleted] = useState(0);
  const [state, setState] = useState<{ busy: boolean; message: string }>({ busy: false, message: '' });

  useEffect(() => () => { pending.current?.abort(); pending.current = undefined; }, [editor]);
  useEffect(() => {
    if (locked && pending.current) { pending.current.abort(); pending.current = undefined; setState({ busy: false, message: '' }); }
  }, [locked]);

  async function start(file: File, position?: number) {
    const options = latest.current;
    if (!editor || editor.isDestroyed || options.disabled || options.readOnly || pending.current) return;
    const host = options.uploadImage;
    if (!host) { setState({ busy: false, message: 'Image upload is unavailable. Use an image URL if enabled.' }); return; }
    const controller = new AbortController();
    pending.current = controller;
    retryFile.current = file;
    let insertion = position ?? editor.state.selection.to;
    const track = ({ transaction }: EditorEvents['transaction']) => {
      if (transaction.getMeta('preventUpdate')) controller.abort();
      const mapped = transaction.mapping.mapResult(insertion);
      if (mapped.deletedAcross) controller.abort();
      insertion = mapped.pos;
    };
    const duration = options.uploadConstraints?.timeoutMs ?? 30000;
    const timeout = setTimeout(() => controller.abort(new Error('Image upload timed out. Retry or cancel the upload.')),
      Number.isFinite(duration) ? Math.max(100, Math.min(duration, 120000)) : 30000);
    let rejectAbort: ((reason: unknown) => void) | undefined;
    const aborted = new Promise<never>((_resolve, reject) => { rejectAbort = reject; });
    const onAbort = () => rejectAbort?.(controller.signal.reason ?? new Error('Upload cancelled.'));
    controller.signal.addEventListener('abort', onAbort, { once: true });
    const wait = <T,>(work: Promise<T>) => Promise.race([work, aborted]);
    editor.on('transaction', track);
    setState({ busy: true, message: 'Checking image…' });
    try {
      const constraints = options.uploadConstraints;
      const allowed = constraints?.allowedMimeTypes ?? ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
      if (!allowed.includes(file.type) || !['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type)
        || !file.size || file.size > (constraints?.maxBytes ?? 10_000_000)) throw new Error('Unsupported image type or file size.');
      const header = new Uint8Array(await wait(file.slice(0, 16).arrayBuffer()));
      const ascii = (from: number, to: number) => String.fromCharCode(...header.slice(from, to));
      const valid = file.type === 'image/png' ? header[0] === 137 && ascii(1, 4) === 'PNG'
        : file.type === 'image/jpeg' ? header[0] === 255 && header[1] === 216 && header[2] === 255
        : file.type === 'image/gif' ? /^GIF8[79]a$/.test(ascii(0, 6)) : ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
      if (!valid) throw new Error('The image signature does not match its type.');
      const bitmap = await wait(createImageBitmap(file).then(image => {
        if (controller.signal.aborted) { image.close(); throw controller.signal.reason; }
        return image;
      }));
      const tooLarge = bitmap.width > (constraints?.maxWidth ?? 12000) || bitmap.height > (constraints?.maxHeight ?? 12000);
      bitmap.close();
      if (tooLarge) throw new Error('Image dimensions exceed the limit.');
      if (controller.signal.aborted) return;
      setState({ busy: true, message: 'Uploading image…' });
      const result = await wait(host(file, { signal: controller.signal, onProgress: progress => {
        if (!controller.signal.aborted && pending.current === controller && Number.isFinite(progress)) setState({ busy: true, message: 'Uploading image: ' + Math.round(Math.max(0, Math.min(100, progress))) + '%' });
      } }));
      if (controller.signal.aborted || pending.current !== controller || editor.isDestroyed || latest.current.readOnly || latest.current.disabled) return;
      const src = safeImageUrl(result.url);
      if (!src) throw new Error('Upload returned an unsafe image URL.');
      editor.chain().setMeta('bsRichTextOrigin', 'upload').insertContentAt(insertion, {
        type: 'image', attrs: { src, alt: result.alt ?? file.name },
      }, { updateSelection: false }).run();
      retryFile.current = undefined;
      setState({ busy: false, message: 'Image inserted.' });
      setCompleted(value => value + 1);
    } catch (cause) {
      if (pending.current === controller && !controller.signal.aborted) {
        const error = cause instanceof Error ? cause : new Error(String(cause));
        setState({ busy: false, message: error.message });
        latest.current.onUploadError?.(error);
      }
    } finally {
      clearTimeout(timeout);
      controller.signal.removeEventListener('abort', onAbort);
      editor.off('transaction', track);
      if (pending.current === controller) {
        pending.current = undefined;
        if (controller.signal.aborted) {
          const reason = controller.signal.reason;
          setState({ busy: false, message: reason instanceof Error ? reason.message : 'Upload cancelled.' });
        }
      }
    }
  }

  return {
    ...state, completed, start, retry: retryFile.current ? () => { if (retryFile.current) void start(retryFile.current); } : undefined,
    cancel: () => {
      pending.current?.abort(); pending.current = undefined;
      setState({ busy: false, message: 'Upload cancelled.' });
    },
  };
}
