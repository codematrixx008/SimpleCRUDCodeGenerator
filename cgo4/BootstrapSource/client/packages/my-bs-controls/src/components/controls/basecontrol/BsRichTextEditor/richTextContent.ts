import DOMPurify from 'dompurify';
import { createNodeFromContent, type Editor } from '@tiptap/core';
import { safeImageUrl } from './richTextImages';
import { safeRichLink } from './safeRichLink';
import { isIndent } from './richTextLists';
import { styleRules } from './richTextTypography';
import type { RichTextDocument, RichTextValue, RichTextValueFormat } from './BsRichTextEditor.types';

export function sanitizeRichHtml(html: string, maxLength?: number, allowRelative = false) {
  if (maxLength !== undefined && html.length > Math.min(maxLength, 1_000_000)) throw new Error('Rich text input exceeds the allowed size.');
  const fragment = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: ['p', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b', 'em', 'i', 'u', 's',
      'del', 'strike', 'code', 'pre', 'blockquote', 'hr', 'ol', 'ul', 'li', 'a', 'span', 'mark', 'sub', 'sup', 'div', 'label', 'input', 'table', 'tbody', 'thead', 'tfoot', 'tr', 'td', 'th', 'img', 'figure', 'figcaption'],
    ALLOWED_ATTR: ['href', 'start', 'style', 'data-color', 'data-type', 'data-checked', 'data-indent', 'dir', 'type', 'checked', 'disabled', 'target', 'rel', 'hidden', 'colspan', 'rowspan', 'colwidth', 'data-colwidth', 'src', 'alt', 'width', 'height', 'data-caption', 'data-image-align', 'data-bs-image'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
  for (const element of fragment.querySelectorAll<HTMLElement>('[hidden], [style]')) {
    if (element.hidden || element.style.display === 'none' || element.style.visibility === 'hidden'
      || /(?:^|;)\s*mso-hide\s*:\s*all\b/i.test(element.getAttribute('style') ?? '')) element.remove();
  }
  if (maxLength !== undefined) {
    const stack = Array.from(fragment.children, node => ({ node, depth: 1 }));
    let visited = 0;
    while (stack.length) {
      const { node, depth } = stack.pop()!;
      if (++visited > 25000 || depth > 80) throw new Error('Rich text markup is too deeply nested or complex.');
      for (const child of node.children) stack.push({ node: child, depth: depth + 1 });
    }
  }
  // Office and Docs may represent inline marks with CSS and use a normal-weight bold wrapper.
  for (let element of fragment.querySelectorAll<HTMLElement>('span[style], b[style], strong[style]')) {
    const { fontWeight, fontStyle, textDecorationLine } = element.style;
    if (element.tagName !== 'SPAN' && ['normal', '400'].includes(fontWeight)) {
      const span = element.ownerDocument.createElement('span');
      span.setAttribute('style', element.style.cssText);
      span.append(...element.childNodes);
      element.replaceWith(span);
      element = span;
    }
    const marks = [
      ...(element.tagName === 'SPAN' && (fontWeight === 'bold' || Number(fontWeight) >= 600) ? ['strong'] : []),
      ...(fontStyle === 'italic' ? ['em'] : []),
      ...(textDecorationLine.includes('underline') ? ['u'] : []),
      ...(textDecorationLine.includes('line-through') ? ['s'] : []),
    ];
    for (const tag of marks) {
      const mark = element.ownerDocument.createElement(tag);
      mark.append(...element.childNodes);
      element.append(mark);
    }
  }
  for (const element of fragment.querySelectorAll<HTMLElement>('[style], [data-color]')) {
    const allowed = Object.entries(styleRules).flatMap(([name, validate]) => {
      const value = element.style.getPropertyValue(name).trim();
      return validate(value) ? [name + ': ' + value] : [];
    });
    if (allowed.length) element.setAttribute('style', allowed.join('; '));
    else element.removeAttribute('style');
    if (!styleRules.color(element.getAttribute('data-color') ?? '')) element.removeAttribute('data-color');
  }
  for (const element of fragment.querySelectorAll('[data-type], [data-checked], [data-indent], [dir], input')) {
    const taskItem = element.matches('li[data-type="taskItem"]');
    const taskList = element.matches('ul[data-type="taskList"]');
    if (!taskItem && !taskList) element.removeAttribute('data-type');
    if (taskItem) element.setAttribute('data-checked', String(element.getAttribute('data-checked') === 'true'));
    else element.removeAttribute('data-checked');
    if (!element.matches('p, h1, h2, h3, h4, h5, h6') || !isIndent(Number(element.getAttribute('data-indent')))) {
      element.removeAttribute('data-indent');
    }
    if (!['ltr', 'rtl', 'auto'].includes(element.getAttribute('dir') ?? '')) element.removeAttribute('dir');
    if (element.matches('input')) {
      if (!element.matches('li[data-type="taskItem"] > label > input[type="checkbox"]')) element.remove();
      else element.setAttribute('disabled', '');
    }
  }
  for (const element of fragment.querySelectorAll('a, [target], [rel]')) {
    const href = element.matches('a') && safeRichLink(element.getAttribute('href'), allowRelative);
    if (!href) element.removeAttribute('href');
    else element.setAttribute('href', href);
    if (href && element.getAttribute('target') === '_blank') element.setAttribute('rel', 'noopener noreferrer');
    else { element.removeAttribute('target'); element.removeAttribute('rel'); }
  }
  for (const cell of fragment.querySelectorAll('td, th')) {
    for (const attr of ['colspan', 'rowspan']) {
      if (!/^[1-9][0-9]?$/.test(cell.getAttribute(attr) ?? '')) cell.removeAttribute(attr);
    }
    for (const attr of ['colwidth', 'data-colwidth']) {
      const widths = (cell.getAttribute(attr) ?? '').split(',');
      if (widths.length > 99 || !widths.every(width => /^\d{1,4}$/.test(width) && Number(width) <= 2000)) cell.removeAttribute(attr);
    }
  }
  for (const image of fragment.querySelectorAll('img')) {
    if (!safeImageUrl(image.getAttribute('src'))) { image.remove(); continue; }
    for (const attr of ['width', 'height']) {
      const size = image.getAttribute(attr) ?? '';
      if (!/^[1-9][0-9]{0,3}$/.test(size) || Number(size) > 2000) image.removeAttribute(attr);
    }
    if (!['left', 'center', 'right'].includes(image.getAttribute('data-image-align') ?? '')) image.removeAttribute('data-image-align');
    if ((image.getAttribute('data-caption') ?? '').length > 500) image.removeAttribute('data-caption');
  }
  // Normalize editor-owned figures before rebuilding literal, bounded captions.
  for (const figure of fragment.querySelectorAll('figure[data-bs-image]')) {
    const image = figure.querySelector(':scope > img');
    if (image) figure.replaceWith(image);
    else figure.remove();
  }
  for (const image of fragment.querySelectorAll('img[data-caption]')) {
    const caption = image.getAttribute('data-caption');
    if (!caption) continue;
    const figure = image.ownerDocument.createElement('figure');
    figure.setAttribute('data-bs-image', '');
    const text = image.ownerDocument.createElement('figcaption');
    text.textContent = caption;
    image.replaceWith(figure);
    figure.append(image, text);
  }
  const template = document.createElement('template');
  template.content.append(fragment);
  return template.innerHTML;
}

export function readRichDocument(editor: Editor, value: RichTextValue, format: RichTextValueFormat, maxLength?: number, allowRelative = false) {
  if (value === null || value === '') return editor.schema.topNodeType.createAndFill()!;
  if (format === 'html' && typeof value === 'string') {
    const document = createNodeFromContent(sanitizeRichHtml(value, maxLength ?? 1_000_000, allowRelative), editor.schema, { slice: false });
    if ('type' in document && document.type === editor.schema.topNodeType) return document;
  }
  if (format === 'json' && typeof value === 'object' && value.schemaVersion === 1 && value.format === 'json') {
    const document = editor.schema.nodeFromJSON(value.doc);
    document.check();
    if (document.type === editor.schema.topNodeType) {
      let unsafe = false;
      document.descendants(node => {
        const invalidStyle = (attribute: string, css: string, attrs: Record<string, unknown>) =>
          attrs[attribute] != null && (typeof attrs[attribute] !== 'string' || !styleRules[css](attrs[attribute]));
        unsafe ||= (node.attrs.indent !== undefined && !isIndent(node.attrs.indent))
          || (node.attrs.dir != null && !['ltr', 'rtl', 'auto'].includes(node.attrs.dir))
          || (node.type.name === 'taskItem' && typeof node.attrs.checked !== 'boolean');
        if (node.type.name === 'tableCell' || node.type.name === 'tableHeader') {
          unsafe ||= ['colspan', 'rowspan'].some(key => !Number.isInteger(node.attrs[key]) || node.attrs[key] < 1 || node.attrs[key] > 99);
          const widths = node.attrs.colwidth;
          unsafe ||= widths != null && (!Array.isArray(widths) || widths.length !== node.attrs.colspan
            || widths.some(width => !Number.isInteger(width) || width < 0 || width > 2000));
        }
        if (node.type.name === 'image') {
          unsafe ||= !safeImageUrl(node.attrs.src) || (node.attrs.caption != null && (typeof node.attrs.caption !== 'string' || node.attrs.caption.length > 500)) || ['width', 'height'].some(key => node.attrs[key] != null
            && (!Number.isInteger(node.attrs[key]) || node.attrs[key] < 1 || node.attrs[key] > 2000));
        }
        unsafe ||= invalidStyle('background', 'background-color', node.attrs);
        unsafe ||= invalidStyle('textAlign', 'text-align', node.attrs) || invalidStyle('lineHeight', 'line-height', node.attrs);
        unsafe ||= node.marks.some(mark =>
          (mark.type.name === 'link' && (!safeRichLink(mark.attrs.href, allowRelative)
            || (mark.attrs.target != null && (mark.attrs.target !== '_blank' || !String(mark.attrs.rel).split(/\s+/).includes('noopener')))))
          || invalidStyle('fontFamily', 'font-family', mark.attrs)
          || invalidStyle('fontSize', 'font-size', mark.attrs)
          || invalidStyle('color', 'color', mark.attrs));
      });
      if (unsafe) throw new Error('The document contains an unsupported style or link.');
      return document;
    }
  }
  throw new Error('Rich text value does not match the configured document format.');
}

export function snapshot(editor: Editor | null): RichTextDocument {
  return {
    format: 'json',
    schemaVersion: 1,
    doc: editor?.getJSON() ?? { type: 'doc', content: [{ type: 'paragraph' }] },
  };
}
