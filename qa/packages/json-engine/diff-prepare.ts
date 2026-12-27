import type { JsonValue } from '../contracts/index.ts';
import { hasPrefix, ownValue, parsePointer, toPointer } from './pointer.ts';
import type { ArrayKeyRule, DiffOptions, IgnoreMatch } from './types.ts';
import { DIFF_CONFIG_BYTE_LIMIT, DIFF_REPORT_BYTE_LIMIT } from './types.ts';

export class DiffResourceError extends Error {}
export interface KeyedArray {
  path: string[];
  rule: ArrayKeyRule;
  left: Map<string, { key: string | number; index: number }>;
  right: Map<string, { key: string | number; index: number }>;
}
export interface DiffSnapshot {
  original: JsonValue;
  value: JsonValue;
  paths: WeakMap<object, string[]>;
  arrayIndices: WeakMap<object, number[]>;
  hashes: WeakMap<object, string>;
  maxArrayLength: number;
}
const keyToken = (key: string | number) => `${typeof key}:${String(key)}`;

function keyIndex(array: JsonValue[], key: string, side: string): KeyedArray['left'] {
  const result: KeyedArray['left'] = new Map();
  array.forEach((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item) || !Object.hasOwn(item, key)) throw new Error(`${side}数组第 ${index} 项缺少自有主键 ${JSON.stringify(key)}。`);
    const value = item[key];
    if (!(typeof value === 'string' && value.length > 0) && !(typeof value === 'number' && Number.isSafeInteger(value))) throw new Error(`${side}数组第 ${index} 项主键必须是非空字符串或安全整数。`);
    const identity = keyToken(value as string | number);
    if (result.has(identity)) throw new Error(`${side}数组主键重复：${JSON.stringify(value)}（类型参与匹配）。`);
    result.set(identity, { key: value as string | number, index });
  });
  return result;
}

function configureKeys(left: JsonValue, right: JsonValue, options: DiffOptions): KeyedArray | undefined {
  if (!options.arrayKey) return undefined;
  const { array, key } = options.arrayKey;
  if (!key) throw new Error('数组主键字段名不能为空。');
  const path = parsePointer(array);
  const l = ownValue(left, path); const r = ownValue(right, path);
  if (!l.found || !r.found || !Array.isArray(l.value) || !Array.isArray(r.value)) throw new Error('配置的主键数组路径必须在左右输入中都存在且为数组。');
  return { path, rule: { array, key }, left: keyIndex(l.value, key, '左侧'), right: keyIndex(r.value, key, '右侧') };
}

function ignorePaths(left: JsonValue, right: JsonValue, pointers: string[], keyed: KeyedArray | undefined) {
  const leftPaths = new Set<string>(); const rightPaths = new Set<string>(); const matches: IgnoreMatch[] = [];
  let metadataBytes = 0;
  function addMatch(match: IgnoreMatch) {
    metadataBytes += new TextEncoder().encode(JSON.stringify(match)).byteLength;
    if (metadataBytes > DIFF_REPORT_BYTE_LIMIT) throw new DiffResourceError('忽略命中元数据超过 8 MiB 输出上限；比较未完成。');
    matches.push(match);
  }
  if (pointers.length > 200) throw new Error('每次最多配置 200 个精确忽略路径。');
  if (new Set(pointers).size !== pointers.length) throw new Error('忽略路径重复，请保留一项。');
  for (const pointer of pointers) {
    const path = parsePointer(pointer);
    const l = ownValue(left, path);
    if (keyed) {
      const relative = path.slice(keyed.path.length);
      if (hasPrefix(keyed.path, path) || (l.found && hasPrefix(path, keyed.path) && (relative.length === 1 || (relative.length === 2 && relative[1] === keyed.rule.key)))) {
        throw new Error(`比较配置冲突：忽略 ${JSON.stringify(pointer)} 会覆盖已配置的数组、主键或主键祖先。`);
      }
    }
    if (!l.found) { addMatch({ pointer, leftPath: null, rightPath: null, leftCount: 0, rightCount: 0, status: 'unhit' }); continue; }
    let rightPath: string[] | undefined = path;
    let resolvedKey: string | number | undefined;
    if (keyed && hasPrefix(path, keyed.path) && path.length > keyed.path.length) {
      const leftIndex = Number(path[keyed.path.length]);
      const match = [...keyed.left.entries()].find(([, item]) => item.index === leftIndex);
      if (!match) throw new Error('无法解析忽略路径的左侧主键元素。');
      resolvedKey = match[1].key;
      const rightMatch = keyed.right.get(match[0]);
      rightPath = rightMatch ? [...keyed.path, String(rightMatch.index), ...path.slice(keyed.path.length + 1)] : undefined;
    }
    const r = rightPath ? ownValue(right, rightPath) : { found: false };
    const rightPointer = rightPath && r.found ? toPointer(rightPath) : null;
    leftPaths.add(pointer);
    if (rightPointer !== null) rightPaths.add(rightPointer);
    addMatch({ pointer, leftPath: pointer, rightPath: rightPointer, leftCount: 1, rightCount: r.found ? 1 : 0, status: 'matched', ...(resolvedKey === undefined ? {} : { key: resolvedKey }) });
  }
  return { leftPaths, rightPaths, matches };
}

/** All object keys are encoded, avoiding jsondiffpatch's __proto__ delta setter.
 * Its 0.7.7 nested filter collects children into {}, and result['__proto__']
 * changes that delta's prototype. This adapter also disambiguates its _t tag.
 */
function snapshot(original: JsonValue, ignored: Set<string>, keyed: KeyedArray | undefined): DiffSnapshot {
  const paths = new WeakMap<object, string[]>();
  const arrayIndices = new WeakMap<object, number[]>();
  const hashes = new WeakMap<object, string>();
  let nodes = 0; let maxArrayLength = 0;
  function clone(value: JsonValue, path: string[]): JsonValue {
    if (++nodes > 200_000) throw new DiffResourceError('单侧 Diff 超过 200,000 个值的计算上限。');
    if (ignored.has(toPointer(path))) return null;
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) {
      const result: JsonValue[] = []; const indices: number[] = [];
      value.forEach((item, index) => {
        const childPath = [...path, String(index)];
        if (ignored.has(toPointer(childPath))) return;
        indices.push(index); result.push(clone(item, childPath));
      });
      maxArrayLength = Math.max(maxArrayLength, result.length);
      paths.set(result, path); arrayIndices.set(result, indices);
      return result;
    }
    const result = Object.create(null) as Record<string, JsonValue>;
    for (const [key, item] of Object.entries(value)) {
      const childPath = [...path, key];
      if (!ignored.has(toPointer(childPath))) result[`k:${key}`] = clone(item, childPath);
    }
    paths.set(result, path);
    if (keyed && path.length === keyed.path.length + 1 && hasPrefix(path, keyed.path)) hashes.set(result, `key:${keyToken(value[keyed.rule.key] as string | number)}`);
    return result;
  }
  const value = clone(original, []);
  return { original, value, paths, arrayIndices, hashes, maxArrayLength };
}

export function prepareDiff(left: JsonValue, right: JsonValue, options: DiffOptions) {
  if (new TextEncoder().encode(JSON.stringify(options)).byteLength > DIFF_CONFIG_BYTE_LIMIT) throw new DiffResourceError('比较条件超过 64 KiB 配置上限。');
  // Validate identities on the originals, before any ignore is applied.
  const keyed = configureKeys(left, right, options);
  const ignores = ignorePaths(left, right, options.ignore, keyed);
  const l = snapshot(left, ignores.leftPaths, keyed); const r = snapshot(right, ignores.rightPaths, keyed);
  if (l.maxArrayLength * r.maxArrayLength > 4_000_000) throw new DiffResourceError('数组比较的保守 LCS 预算超过 4,000,000 个单元；请缩小输入。');
  return { left: l, right: r, ignores: ignores.matches, keyed };
}

export function jsonEqual(left: JsonValue, right: JsonValue): boolean {
  if (left === right) return true;
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object' || Array.isArray(left) !== Array.isArray(right)) return false;
  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;
  return keys.every((key) => Object.hasOwn(right, key) && jsonEqual((left as Record<string, JsonValue>)[key]!, (right as Record<string, JsonValue>)[key]!));
}
