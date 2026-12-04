import type { AnyNode } from '../../types/model';

interface ChipProps {
  kind: string;
}

export function Chip({ kind }: ChipProps) {
  return <span className={'chip ' + String(kind).toLowerCase()}>{kind}</span>;
}

interface LockGlyphProps {
  node: Pick<AnyNode, 'locked'>;
}

export function LockGlyph({ node }: LockGlyphProps) {
  return node.locked ? (
    <span className="lock-glyph" title="Locked">
      🔒
    </span>
  ) : null;
}
