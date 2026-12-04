import Image from '@tiptap/extension-image';
import { richTextImageView } from './richTextImageView';
import { safeRichLink } from './safeRichLink';

export function safeImageUrl(value: unknown) {
  const url = safeRichLink(value);
  return url && /^https?:\/\//i.test(url) ? url : undefined;
}

export const RichTextImage = Image.extend({
  addNodeView() { return richTextImageView; },
  parseHTML() {
    return [{
      tag: 'figure[data-bs-image]',
      getAttrs: element => {
        const image = element.querySelector(':scope > img');
        const src = safeImageUrl(image?.getAttribute('src'));
        if (!image || !src) return false;
        return {
          src, alt: image.getAttribute('alt'), width: Number(image.getAttribute('width')) || null,
          height: Number(image.getAttribute('height')) || null,
          align: image.getAttribute('data-image-align') ?? 'left',
          caption: image.getAttribute('data-caption') ?? '',
        };
      },
    }, ...(this.parent?.() ?? [])];
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: 'left',
        parseHTML: node => node.getAttribute('data-image-align'),
        renderHTML: attributes => ({ 'data-image-align': attributes.align }),
      },
      caption: {
        default: '',
        parseHTML: node => node.getAttribute('data-caption'),
        renderHTML: attributes => attributes.caption ? { 'data-caption': attributes.caption } : {},
      },
    };
  },
}).configure({ allowBase64: false, resize: { enabled: true, minWidth: 32, minHeight: 24, alwaysPreserveAspectRatio: true } });
