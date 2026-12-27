import type { JsonValue } from '../contracts/index.ts';
import { DATA_BYTE_LIMIT, JSON_DEPTH_LIMIT } from './types.ts';
import type { JsonIssue, ParseResult } from './types.ts';

const utf8 = new TextEncoder();
class ParseFailure extends Error {
  constructor(readonly code: string, message: string, readonly offset: number, readonly kind: JsonIssue['kind'] = 'syntax') { super(message); }
}

/** Test integrality from the token, before Number can round an unsafe integer. */
function unsafeInteger(token: string): boolean {
  const unsigned = token.replace(/^-/, '');
  const [mantissa = '', exponentText = '0'] = unsigned.toLowerCase().split('e');
  const decimal = mantissa.indexOf('.');
  const fractionLength = decimal < 0 ? 0 : mantissa.length - decimal - 1;
  const digits = mantissa.replace('.', '').replace(/^0+/, '');
  if (!digits) return false;
  const exponent = Number(exponentText);
  const scale = exponent - fractionLength;
  if (scale >= 0) {
    if (digits.length + scale > 16) return true;
    return BigInt(digits + '0'.repeat(scale)) > BigInt(Number.MAX_SAFE_INTEGER);
  }
  const places = -scale;
  if (places > digits.length || !digits.endsWith('0'.repeat(Math.min(places, digits.length)))) return false;
  const integerDigits = digits.slice(0, digits.length - places);
  return integerDigits.length > 16 || BigInt(integerDigits || '0') > BigInt(Number.MAX_SAFE_INTEGER);
}

/** Strict JSON, decoded duplicate keys, bounded containers, and safe own properties. */
export function parseStrictJson(text: string, byteLimit = DATA_BYTE_LIMIT): ParseResult {
  let cursor = 0;
  try {
    const bytes = utf8.encode(text).byteLength;
    if (bytes > byteLimit) throw new ParseFailure('byte_limit', `UTF-8 输入 ${bytes} 字节，超过 ${byteLimit} 字节上限。`, 0, 'resource');
    const fail = (message: string, code = 'invalid_json', at = cursor): never => { throw new ParseFailure(code, message, at); };
    const whitespace = () => { while (cursor < text.length && /[\u0020\t\r\n]/.test(text[cursor]!)) cursor++; };
    function string(): string {
      const start = cursor++;
      while (cursor < text.length) {
        const code = text.charCodeAt(cursor++);
        if (code === 34) {
          try { return JSON.parse(text.slice(start, cursor)) as string; }
          catch { return fail('字符串转义无效。', 'invalid_string', start); }
        }
        if (code < 32) return fail('字符串不能包含未转义的控制字符。', 'invalid_string', cursor - 1);
        if (code === 92) {
          const escaped = text[cursor++];
          if (escaped === 'u') {
            if (!/^[0-9a-fA-F]{4}$/.test(text.slice(cursor, cursor + 4))) return fail('Unicode 转义必须包含四个十六进制字符。', 'invalid_string', cursor - 2);
            cursor += 4;
          } else if (escaped === undefined || !'"\\/bfnrt'.includes(escaped)) return fail('字符串转义无效。', 'invalid_string', cursor - 2);
        }
      }
      return fail('字符串缺少结束引号。', 'unexpected_end', start);
    }
    function value(depth: number): JsonValue {
      whitespace();
      const char = text[cursor];
      if (char === '"') return string();
      if (char === '{' || char === '[') {
        if (depth >= JSON_DEPTH_LIMIT) return fail(`容器嵌套超过 ${JSON_DEPTH_LIMIT} 层。`, 'depth_limit');
        const array = char === '[';
        cursor++; whitespace();
        const close = array ? ']' : '}';
        const output: JsonValue[] | Record<string, JsonValue> = array ? [] : {};
        const keys = new Set<string>();
        if (text[cursor] === close) { cursor++; return output; }
        while (cursor < text.length) {
          if (array) (output as JsonValue[]).push(value(depth + 1));
          else {
            whitespace();
            if (text[cursor] !== '"') return fail('对象字段名必须使用双引号。');
            const at = cursor;
            const key = string();
            if (keys.has(key)) return fail(`重复对象键 ${JSON.stringify(key).slice(0, 200)}${key.length > 200 ? '…（名称截断）' : ''}。`, 'duplicate_key', at);
            keys.add(key); whitespace();
            if (text[cursor++] !== ':') return fail('字段名后需要冒号。', 'invalid_json', cursor - 1);
            Object.defineProperty(output, key, { value: value(depth + 1), enumerable: true, writable: true, configurable: true });
          }
          whitespace();
          if (text[cursor] === close) { cursor++; return output; }
          if (text[cursor++] !== ',') return fail(`需要逗号或 ${close}。`, 'invalid_json', cursor - 1);
          whitespace();
          if (text[cursor] === close) return fail('严格 JSON 不允许尾随逗号。');
        }
        return fail(`缺少结束符 ${close}。`, 'unexpected_end');
      }
      for (const [literal, result] of [['null', null], ['true', true], ['false', false]] as const) {
        if (text.startsWith(literal, cursor)) { cursor += literal.length; return result; }
      }
      const numeric = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(cursor));
      if (numeric) {
        const token = numeric[0]; const at = cursor; cursor += token.length;
        if (unsafeInteger(token)) return fail('整数超出 JavaScript 安全整数范围；请将大整数标识符写成字符串。', 'unsafe_integer', at);
        const number = Number(token);
        if (!Number.isFinite(number)) return fail('数值超出支持范围。', 'number_range', at);
        return number;
      }
      return fail(cursor >= text.length ? '需要 JSON 值，输入已结束。' : '需要严格 JSON 值（不支持 JSON5、注释或单引号）。');
    }
    const result = value(0); whitespace();
    if (cursor !== text.length) fail('JSON 值后存在多余内容。');
    return { ok: true, value: result, bytes };
  } catch (cause) {
    const failure = cause instanceof ParseFailure ? cause : new ParseFailure('parse_internal', '解析未完成。', cursor, 'resource');
    const offset = Math.min(failure.offset, text.length);
    const prefix = text.slice(0, offset);
    const line = (prefix.match(/\n/g)?.length ?? 0) + 1;
    return { ok: false, issue: { kind: failure.code === 'depth_limit' ? 'resource' : failure.kind, code: failure.code, message: failure.message, offset, byteOffset: utf8.encode(prefix).byteLength, line, column: offset - prefix.lastIndexOf('\n') } };
  }
}
