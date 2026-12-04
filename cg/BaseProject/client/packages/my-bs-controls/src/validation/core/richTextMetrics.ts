import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5';
import type { JSONContent } from '@tiptap/core';
import type { RichTextDocument } from '../../components/controls/basecontrol/BsRichTextEditor/BsRichTextEditor.types';

const blocks = new Set([
  'p', 'div', 'blockquote', 'pre', 'li', 'br', 'td', 'th', 'figcaption',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'paragraph', 'heading', 'codeBlock', 'listItem', 'hardBreak', 'tableCell', 'tableHeader', 'taskItem',
]);
const ignored = new Set(['script', 'style', 'template', 'svg', 'iframe', 'object', 'noscript']);

function isWebImage(value: unknown): boolean {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return false;
  try {
    return Boolean(new URL(value).hostname);
  } catch {
    return false;
  }
}

export function richTextMetrics(value: unknown, countMediaAsContent = false) {
  const parts: string[] = [];
  let hasMedia = false;
  function html(node: DefaultTreeAdapterTypes.Node) {
    if (node.nodeName === '#text' && 'value' in node) parts.push(node.value);
    if (!('tagName' in node) || ignored.has(node.tagName) || node.attrs.some(attr => attr.name === 'hidden')) return;
    const block = blocks.has(node.tagName);
    if (block) parts.push(' ');
    if (node.tagName === 'img') hasMedia ||= isWebImage(node.attrs.find(attr => attr.name === 'src')?.value);
    node.childNodes.forEach(html);
    if (block) parts.push(' ');
  }
  function json(node: JSONContent) {
    if (!node || typeof node !== 'object') return;
    const block = blocks.has(node.type ?? '');
    if (block) parts.push(' ');
    if (node.type === 'text' && typeof node.text === 'string') parts.push(node.text);
    if (node.type === 'image') hasMedia ||= isWebImage(node.attrs?.src);
    if (Array.isArray(node.content)) node.content.forEach(json);
    if (block) parts.push(' ');
  }
  if (typeof value === 'string') parseFragment(value).childNodes.forEach(html);
  else if (value && typeof value === 'object') {
    const { schemaVersion, format, doc } = value as Partial<RichTextDocument>;
    if (schemaVersion === 1 && format === 'json' && doc?.type === 'doc') json(doc);
  }
  const text = parts.join('').replace(/[\u200b\ufeff]/g, '').replace(/\s+/gu, ' ').trim();
  return {
    text,
    isEmpty: !text && !(countMediaAsContent && hasMedia),
    characterCount: [...text].length,
    wordCount: text ? text.split(' ').length : 0,
  };
}
