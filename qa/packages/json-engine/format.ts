import { parseStrictJson } from './parse.ts';
import { FORMAT_OUTPUT_BYTE_LIMIT } from './types.ts';
import type { FormatIndent, FormatResult } from './types.ts';

const utf8 = new TextEncoder();
const units = { 0: '', 2: '  ', 4: '    ', '\t': '\t' };
const whitespace = (char: string | undefined) => char === ' ' || char === '\t' || char === '\r' || char === '\n';
class OutputLimit extends Error {}

/** Change only whitespace after strict validation; never reserialize number/string tokens or reorder keys. */
export function formatJson(source: string, indent: FormatIndent = 2): FormatResult {
  if (!Object.hasOwn(units, indent)) return { status: 'config_error', message: '缩进只支持 2 格、4 格、Tab 或压缩。' };
  const parsed = parseStrictJson(source);
  if (!parsed.ok) return parsed.issue.kind === 'resource'
    ? { status: 'incomplete', reason: 'resource', message: parsed.issue.message, input: 'data', issue: parsed.issue }
    : { status: 'json_error', input: 'data', issue: parsed.issue };
  const unit = units[indent];
  const chunks: string[] = [];
  let bytes = 0; let lines = 1; let depth = 0; let previous = ''; let cursor = 0;
  function append(text: string) {
    bytes += utf8.encode(text).byteLength;
    if (bytes > FORMAT_OUTPUT_BYTE_LIMIT) throw new OutputLimit();
    chunks.push(text);
  }
  function newline() { if (unit) { append('\n' + unit.repeat(depth)); lines++; } }
  try {
    while (cursor < source.length) {
      const char = source[cursor]!;
      if (whitespace(char)) { cursor++; continue; }
      if (char === '"') {
        const start = cursor++;
        while (cursor < source.length) {
          if (source[cursor] === '\\') cursor += 2;
          else if (source[cursor++] === '"') break;
        }
        append(source.slice(start, cursor)); previous = '"';
      } else if (char === '{' || char === '[') {
        append(char); depth++; cursor++;
        let next = cursor;
        while (whitespace(source[next])) next++;
        if (source[next] !== (char === '{' ? '}' : ']')) newline();
        previous = char;
      } else if (char === '}' || char === ']') {
        depth--;
        if (previous !== (char === '}' ? '{' : '[')) newline();
        append(char); previous = char; cursor++;
      } else if (char === ',') {
        append(','); newline(); previous = char; cursor++;
      } else if (char === ':') {
        append(unit ? ': ' : ':'); previous = char; cursor++;
      } else {
        const start = cursor++;
        while (cursor < source.length && !whitespace(source[cursor]) && !'{}[],:'.includes(source[cursor]!)) cursor++;
        append(source.slice(start, cursor)); previous = 'value';
      }
    }
    return { status: 'formatted', text: chunks.join(''), bytes, lines, indent };
  } catch (cause) {
    if (!(cause instanceof OutputLimit)) throw cause;
    return { status: 'incomplete', reason: 'resource', message: '格式化结果超过 8 MiB 上限，请减少输入或使用压缩。' };
  }
}
