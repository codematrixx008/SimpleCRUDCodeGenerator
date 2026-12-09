/** Content-Disposition is untrusted text. Prefer RFC 5987 and strip path/control characters. */
export function exportFilename(disposition: string, fallback: string): string {
  const encoded = /(?:^|;)\s*filename\*=UTF-8'[^']*'([^;]+)/i.exec(disposition)?.[1];
  let decoded: string | undefined;
  if (encoded) { try { decoded = decodeURIComponent(encoded.trim()); } catch { /* use filename fallback */ } }
  const plain = /(?:^|;)\s*filename=(?:"([^"\r\n]*)"|([^;\r\n]+))/i.exec(disposition);
  const name = (decoded ?? plain?.[1] ?? plain?.[2] ?? fallback).trim();
  const safe = name.split(/[\\/]/).pop()?.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_').trim();
  return safe && safe !== '.' && safe !== '..' ? safe : fallback;
}
