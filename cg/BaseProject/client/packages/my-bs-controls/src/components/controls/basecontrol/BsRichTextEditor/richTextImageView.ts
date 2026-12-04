import type { NodeViewRenderer } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';

/** A visible image surface with bounded resize and explicit network failure states. */
export const richTextImageView: NodeViewRenderer = ({ node, editor, getPos }) => {
  const dom = document.createElement('figure');
  dom.className = 'bs-rte-image-view';
  dom.contentEditable = 'false';
  const image = document.createElement('img');
  image.draggable = false;
  const status = document.createElement('span');
  status.className = 'bs-rte-image-status';
  status.setAttribute('role', 'status');
  const tools = document.createElement('span');
  tools.className = 'bs-rte-image-recovery';
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Retry image';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = 'Remove image';
  const resize = document.createElement('button');
  resize.type = 'button';
  resize.className = 'bs-rte-image-resize';
  resize.setAttribute('aria-label', 'Resize image');
  resize.textContent = '↔';
  const caption = document.createElement('span');
  caption.className = 'bs-rte-image-caption';
  caption.setAttribute('role', 'textbox');
  caption.setAttribute('aria-label', 'Image caption');
  caption.setAttribute('aria-multiline', 'false');
  let current = node;
  let alive = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let resizing: (() => void) | undefined;
  let loaded = false;

  function finish(ok: boolean) {
    if (!alive) return;
    clearTimeout(timer);
    loaded = ok;
    status.textContent = ok ? '' : 'Image could not be loaded. Check the URL or try again.';
    tools.hidden = ok;
    resize.hidden = !ok || !editor.isEditable;
  }
  function load(src: string) {
    clearTimeout(timer);
    loaded = false;
    status.textContent = 'Loading image…';
    tools.hidden = true;
    resize.hidden = true;
    image.src = src;
    timer = setTimeout(() => finish(false), 15000);
    if (image.complete && image.naturalWidth) finish(true);
  }
  function sync() {
    image.alt = String(current.attrs.alt ?? '');
    const width = Number(current.attrs.width);
    const height = Number(current.attrs.height);
    if (width > 0) image.setAttribute('width', String(width)); else image.removeAttribute('width');
    if (height > 0) image.setAttribute('height', String(height)); else image.removeAttribute('height');
    dom.dataset.imageAlign = ['left', 'center', 'right'].includes(current.attrs.align) ? current.attrs.align : 'left';
    image.dataset.imageAlign = dom.dataset.imageAlign;
    const text = String(current.attrs.caption ?? '');
    if (text) image.dataset.caption = text; else image.removeAttribute('data-caption');
    if (caption !== document.activeElement) caption.textContent = text;
    caption.hidden = !text;
    caption.contentEditable = String(editor.isEditable);
    remove.hidden = !editor.isEditable;
    resize.hidden = !loaded || !editor.isEditable;
  }
  function change(attrs: Record<string, unknown>) {
    const pos = getPos();
    if (!alive || typeof pos !== 'number' || !editor.isEditable) return;
    editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, ...attrs }));
  }
  image.onload = () => finish(true);
  image.onerror = () => finish(false);
  retry.onclick = () => load(String(current.attrs.src));
  remove.onclick = () => {
    const pos = getPos();
    if (typeof pos === 'number' && editor.isEditable) editor.view.dispatch(editor.state.tr.delete(pos, pos + current.nodeSize));
  };
  caption.onfocus = sync;
  caption.onbeforeinput = event => { if (!editor.isEditable) event.preventDefault(); };
  caption.onblur = () => {
    const text = (caption.textContent ?? '').slice(0, 500);
    if (text !== current.attrs.caption) change({ caption: text });
  };
  caption.onkeydown = event => {
    if (event.key === 'Enter') { event.preventDefault(); caption.blur(); }
    if (event.key === 'Escape') { event.preventDefault(); caption.textContent = String(current.attrs.caption ?? ''); caption.blur(); }
  };
  image.onclick = () => {
    const pos = getPos();
    if (typeof pos === 'number') editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
  };
  resize.onkeydown = event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const width = Math.max(32, Math.min(2000, Math.round(image.getBoundingClientRect().width + (event.key === 'ArrowRight' ? 10 : -10))));
    const ratio = image.naturalWidth / image.naturalHeight || 1;
    change({ width, height: Math.max(1, Math.min(2000, Math.round(width / ratio))) });
  };
  resize.onpointerdown = event => {
    if (!editor.isEditable) return;
    event.preventDefault();
    resizing?.();
    const start = image.getBoundingClientRect();
    const startX = event.clientX;
    const ratio = start.width / start.height || 1;
    let width = Math.round(start.width);
    const move = (next: PointerEvent) => {
      width = Math.max(32, Math.min(2000, Math.round(start.width + next.clientX - startX)));
      image.style.width = width + 'px';
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', commit);
      window.removeEventListener('pointercancel', cleanup);
      image.style.width = '';
      resizing = undefined;
    };
    const commit = () => {
      cleanup();
      change({ width, height: Math.max(1, Math.min(2000, Math.round(width / ratio))) });
    };
    resizing = cleanup;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', commit, { once: true });
    window.addEventListener('pointercancel', cleanup, { once: true });
  };
  tools.append(retry, remove);
  dom.append(image, resize, status, tools, caption);
  sync();
  load(String(current.attrs.src ?? ''));
  return {
    dom,
    update(next) {
      if (next.type !== current.type) return false;
      const replaced = next.attrs.src !== current.attrs.src;
      current = next;
      sync();
      if (replaced) load(String(next.attrs.src));
      return true;
    },
    selectNode() { dom.classList.add('ProseMirror-selectednode'); },
    deselectNode() { dom.classList.remove('ProseMirror-selectednode'); },
    stopEvent: event => event.target instanceof Node && (tools.contains(event.target) || caption.contains(event.target) || resize.contains(event.target)),
    ignoreMutation: () => true,
    destroy() { alive = false; clearTimeout(timer); resizing?.(); image.onload = null; image.onerror = null; },
  };
};
