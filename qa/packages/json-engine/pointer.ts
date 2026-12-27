import type { JsonValue } from '../contracts/index.ts';

export function parsePointer(pointer: string): string[] {
  if (pointer === '') return [];
  if (!pointer.startsWith('/') || /~(?:[^01]|$)/.test(pointer)) throw new Error(`无效 JSON Pointer：${pointer}。使用 / 分隔，并以 ~0、~1 转义。`);
  return pointer.slice(1).split('/').map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'));
}
export function toPointer(segments: readonly string[]): string {
  return segments.map((segment) => `/${segment.replace(/~/g, '~0').replace(/\//g, '~1')}`).join('');
}
export function hasPrefix(path: readonly string[], prefix: readonly string[]): boolean {
  return prefix.length <= path.length && prefix.every((segment, index) => path[index] === segment);
}
export interface FoundValue { found: boolean; value?: JsonValue }
export function ownValue(root: JsonValue, segments: readonly string[]): FoundValue {
  let current = root;
  for (const segment of segments) {
    if (current === null || typeof current !== 'object') return { found: false };
    if (Array.isArray(current) && !/^(0|[1-9]\d*)$/.test(segment)) return { found: false };
    if (!Object.hasOwn(current, segment)) return { found: false };
    current = (current as Record<string, JsonValue>)[segment]!;
  }
  return { found: true, value: current };
}
