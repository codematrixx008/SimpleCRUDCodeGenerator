/** Format whitespace only, preserving numeric precision, duplicate keys and string escapes. */
export function formatBsJson(text: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed === null || typeof parsed !== 'object') return;
  } catch {
    return;
  }

  const tokens = text.match(/"(?:[^"\\]|\\.)*"|[{}\[\],:]|[^\s{}\[\],:]+/g) ?? [];
  let depth = 0;
  const indent = () => '\n' + '  '.repeat(depth);
  const output: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    switch (token) {
      case '{':
      case '[':
        if (tokens[i + 1] === (token === '{' ? '}' : ']')) {
          output.push(token, tokens[++i]);
        } else {
          depth++;
          output.push(token, indent());
        }
        break;
      case '}':
      case ']':
        depth--;
        output.push(indent(), token);
        break;
      case ',':
        output.push(token, indent());
        break;
      case ':':
        output.push(': ');
        break;
      default:
        output.push(token);
    }
  }
  return output.join('');
}
