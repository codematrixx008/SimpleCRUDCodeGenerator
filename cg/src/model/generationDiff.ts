export type DiffLine = {
  kind: 'same' | 'removed' | 'added';
  text: string;
  oldLine?: number;
  newLine?: number;
};

/** Exact line diff; bounded memory/time for very large files. */
export function diffSource(original: string, generated: string): DiffLine[] | null {
  const lines = (value: string) => value.replace(/\r\n/g, '\n').split('\n');
  const a = lines(original), b = lines(generated);
  const stride = b.length + 1;
  if ((a.length + 1) * stride > 2_000_000) return null;
  const table = new Uint32Array((a.length + 1) * stride);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * stride + j] = a[i] === b[j]
        ? 1 + table[(i + 1) * stride + j + 1]
        : Math.max(table[(i + 1) * stride + j], table[i * stride + j + 1]);
    }
  }
  const result: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      result.push({ kind: 'same', text: a[i], oldLine: ++i, newLine: ++j });
    } else if (i < a.length && (j === b.length || table[(i + 1) * stride + j] >= table[i * stride + j + 1])) {
      result.push({ kind: 'removed', text: a[i], oldLine: ++i });
    } else {
      result.push({ kind: 'added', text: b[j], newLine: ++j });
    }
  }
  return result;
}
