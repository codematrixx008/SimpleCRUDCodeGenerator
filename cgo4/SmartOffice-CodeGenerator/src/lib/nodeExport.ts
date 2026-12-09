/* Render a schema node to SVG / PNG and copy it to the clipboard.
   Falls back to downloading the file when the clipboard is unavailable. */
import type { AnyNode, ChildNode, ControlNode, NodeKind, PageNode, SectionNode, TabNode } from '../types/model';
import { downloadBlob } from './download';

const PAD = 14;
const SEC_HEAD = 34;
const CTRL_H = 54;
const ROW_H = 62;
const SEC_GAP = 10;
const EMPTY_H = 44;

interface ThemeColors {
  fill: string;
  stroke: string;
  text: string;
}

const C = {
  bg: '#14161b',
  line: '#3a404b',
  control: { fill: '#2a2415', stroke: '#6b5a24', text: '#f2d988', sub: '#948a68' },
  section: { fill: '#1b241f', stroke: '#38604a', text: '#a5e8c2', head: '#1d2b23' },
  child: { fill: '#1d1a28', stroke: '#5b468c', text: '#cbb4ff', head: '#241c38' },
  tab: { fill: '#191c22', stroke: '#4a5160', text: '#dbeaff', head: '#1f2a36' },
};

interface SvgBox {
  width: number;
  height: number;
  svg: string;
}

interface TextOptions {
  size?: number;
  fill?: string;
  weight?: number;
  mono?: boolean;
}

const esc = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const rect = (
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  stroke: string,
  rx = 5
): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>`;

const text = (
  x: number,
  y: number,
  value: unknown,
  { size = 12, fill = '#dbe3ef', weight = 400, mono = false }: TextOptions = {}
): string =>
  `<text x="${x}" y="${y}" fill="${fill}" font-family="${
    mono ? 'Consolas,monospace' : 'Inter,Arial,sans-serif'
  }" font-size="${size}" font-weight="${weight}">${esc(value)}</text>`;

const line = (x1: number, y1: number, x2: number, y2: number): string =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${C.line}" stroke-width="1"/>`;

function drawControl(control: ControlNode, x: number, y: number, w: number): string {
  return [
    rect(x, y, w, CTRL_H, C.control.fill, C.control.stroke, 4),
    text(x + 10, y + 22, control.label || control.name, {
      size: 11.5,
      fill: C.control.text,
      weight: 600,
    }),
    text(x + 10, y + 40, control.field || control.name, {
      size: 9.5,
      fill: C.control.sub,
      mono: true,
    }),
  ].join('');
}

function sectionHeight(section: SectionNode): number {
  const count = (section.controls || []).length;
  const rows = Math.max(1, Math.ceil(count / 2));
  return SEC_HEAD + PAD * 2 + rows * ROW_H;
}

function drawSection(section: SectionNode, x: number, y: number, w: number): { height: number; svg: string } {
  const h = sectionHeight(section);
  const controls = section.controls || [];
  const gap = 10;
  const cw = (w - PAD * 2 - gap) / 2;
  const parts = [
    rect(x, y, w, h, C.section.fill, C.section.stroke, 6),
    rect(x, y, w, SEC_HEAD, C.section.head, C.section.stroke, 6),
    text(x + 11, y + 22, section.name, { size: 12, fill: C.section.text, weight: 650 }),
    text(
      x + w - 12,
      y + 22,
      `r${section.row ?? 0} c${section.col ?? 0} · ${section.colSpan ?? 1}×${section.rowSpan ?? 1}`,
      { size: 9.5, fill: '#7f9c8d', mono: true }
    ),
    line(x, y + SEC_HEAD, x + w, y + SEC_HEAD),
  ];
  if (!controls.length) {
    parts.push(text(x + 12, y + SEC_HEAD + 28, 'No controls', { size: 11, fill: '#6d7480' }));
  }
  controls.forEach((control, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    parts.push(
      drawControl(control, x + PAD + col * (cw + gap), y + SEC_HEAD + PAD + row * ROW_H, cw)
    );
  });
  return { height: h, svg: parts.join('') };
}

function blockHeights(sections: SectionNode[], _width: number): { heights: number[]; total: number } {
  const heights = sections.map((section) => sectionHeight(section));
  const total =
    heights.reduce((sum, h) => sum + h, 0) + Math.max(0, sections.length - 1) * SEC_GAP;
  return { heights, total };
}

function controlSvg(node: ControlNode): SvgBox {
  const width = 320;
  const height = CTRL_H + PAD * 2;
  return { width, height, svg: drawControl(node, PAD, PAD, width - PAD * 2) };
}

function sectionSvg(node: SectionNode): SvgBox {
  const width = 520;
  const drawn = drawSection(node, PAD, PAD, width - PAD * 2);
  return { width, height: drawn.height + PAD * 2, svg: drawn.svg };
}

function childSvg(node: ChildNode): SvgBox {
  const width = 680;
  const sections = node.sections || [];
  const frameX = PAD;
  const frameW = width - PAD * 2;
  const bodyX = PAD * 2;
  const bodyW = width - PAD * 4;
  const { heights, total } = blockHeights(sections, bodyW);
  const bodyH = sections.length ? total : EMPTY_H;
  const height = PAD + SEC_HEAD + PAD + bodyH + PAD;

  const parts = [
    rect(frameX, PAD, frameW, height - PAD * 2, C.child.fill, C.child.stroke, 7),
    text(frameX + 12, PAD + 22, node.name, { size: 13, fill: C.child.text, weight: 650 }),
    text(frameX + frameW - 12, PAD + 22, `${sections.length} sections`, {
      size: 10,
      fill: '#8f7fb8',
    }),
    line(frameX, PAD + SEC_HEAD, frameX + frameW, PAD + SEC_HEAD),
  ];
  let y = PAD + SEC_HEAD + PAD;
  sections.forEach((section, i) => {
    parts.push(drawSection(section, bodyX, y, bodyW).svg);
    y += heights[i] + SEC_GAP;
  });
  if (!sections.length) {
    parts.push(text(bodyX, y + 24, 'No sections yet', { size: 11, fill: '#6d7480' }));
  }
  return { width, height, svg: parts.join('') };
}

function tabSvg(node: TabNode): SvgBox {
  const width = 720;
  const children = node.children || [];
  const frameX = PAD;
  const frameW = width - PAD * 2;
  const parts = [
    rect(frameX, PAD, frameW, SEC_HEAD, C.tab.head, C.tab.stroke, 6),
    text(frameX + 12, PAD + 22, node.name, { size: 13, fill: C.tab.text, weight: 650 }),
    text(frameX + frameW - 12, PAD + 22, `${children.length} child tabs`, {
      size: 10,
      fill: '#8fa2b6',
    }),
  ];
  let y = PAD + SEC_HEAD + 12;

  children.forEach((child) => {
    const sections = child.sections || [];
    const innerX = frameX + 12;
    const innerW = frameW - 24;
    const { heights, total } = blockHeights(sections, innerW);
    const bodyH = sections.length ? total : EMPTY_H;
    const frameH = SEC_HEAD + PAD + bodyH + PAD;
    parts.push(rect(frameX, y, frameW, frameH, C.child.fill, C.child.stroke, 6));
    parts.push(text(innerX, y + 21, child.name, { size: 12, fill: C.child.text, weight: 600 }));
    parts.push(
      text(frameX + frameW - 12, y + 21, `${sections.length} sections`, {
        size: 9.5,
        fill: '#8f7fb8',
      })
    );
    parts.push(line(frameX, y + SEC_HEAD - 4, frameX + frameW, y + SEC_HEAD - 4));
    let cy = y + SEC_HEAD + PAD;
    sections.forEach((section, si) => {
      parts.push(drawSection(section, innerX, cy, innerW).svg);
      cy += heights[si] + SEC_GAP;
    });
    if (!sections.length) {
      parts.push(text(innerX, cy + 24, 'No sections yet', { size: 11, fill: '#6d7480' }));
    }
    y += frameH + 10;
  });

  return { width, height: y + PAD - 10, svg: parts.join('') };
}

function pageSvg(node: PageNode): SvgBox {
  const width = 720;
  const tabs = node.tabs || [];
  const parts = [
    rect(PAD, PAD, width - PAD * 2, SEC_HEAD, C.tab.head, C.tab.stroke, 6),
    text(PAD + 12, PAD + 22, node.name, { size: 13, fill: C.tab.text, weight: 650 }),
    text(PAD + width - PAD * 2 - 12, PAD + 22, `${tabs.length} tabs`, {
      size: 10,
      fill: '#8fa2b6',
    }),
  ];
  let y = PAD + SEC_HEAD + 12;
  tabs.forEach((tab) => {
    const childCount = (tab.children || []).length;
    const sectionCount = (tab.children || []).reduce((n, c) => n + (c.sections || []).length, 0);
    parts.push(rect(PAD, y, width - PAD * 2, 32, '#1e222b', C.line, 4));
    parts.push(text(PAD + 12, y + 21, tab.name, { size: 11.5, fill: '#c9d6e5', weight: 600 }));
    parts.push(
      text(
        PAD + width - PAD * 2 - 12,
        y + 21,
        `${childCount} children · ${sectionCount} sections`,
        { size: 9.5, fill: '#7d8896' }
      )
    );
    y += 38;
  });
  return { width, height: y + PAD - 8, svg: parts.join('') };
}

export interface NodeSvg {
  svg: string;
  width: number;
  height: number;
  name: string;
}

/** Render any node type to a standalone SVG document. */
export function nodeToSvg(node: AnyNode, kind: NodeKind): NodeSvg {
  const inner =
    kind === 'Control'
      ? controlSvg(node as ControlNode)
      : kind === 'Section'
        ? sectionSvg(node as SectionNode)
        : kind === 'Child'
          ? childSvg(node as ChildNode)
          : kind === 'Tab'
            ? tabSvg(node as TabNode)
            : pageSvg(node as PageNode);
  const width = Math.ceil(inner.width);
  const height = Math.ceil(inner.height);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="100%" height="100%" fill="${C.bg}"/>` +
    inner.svg +
    '</svg>';
  return { svg, width, height, name: node.name || kind };
}

const safeName = (name: string): string =>
  String(name || 'node')
    .replace(/[^\w\- ]+/g, '_')
    .trim()
    .replace(/\s+/g, '-') || 'node';

export type CopyResult = 'clipboard' | 'download';

export async function copyNodeAsSvg(node: AnyNode, kind: NodeKind): Promise<CopyResult> {
  const { svg, name } = nodeToSvg(node, kind);
  try {
    await navigator.clipboard.writeText(svg);
    return 'clipboard';
  } catch {
    downloadBlob(`${safeName(name)}.svg`, new Blob([svg], { type: 'image/svg+xml' }));
    return 'download';
  }
}

async function renderPng(svg: string, width: number, height: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    img.src = url;
    if (img.decode) await img.decode();
    else
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('PNG encode failed'))),
        'image/png'
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function copyNodeAsImage(node: AnyNode, kind: NodeKind): Promise<CopyResult> {
  const { svg, width, height, name } = nodeToSvg(node, kind);
  const png = await renderPng(svg, width, height);
  try {
    if (!navigator.clipboard || typeof window.ClipboardItem === 'undefined') {
      throw new Error('Clipboard images are not supported');
    }
    await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': png })]);
    return 'clipboard';
  } catch {
    downloadBlob(`${safeName(name)}.png`, png);
    return 'download';
  }
}
