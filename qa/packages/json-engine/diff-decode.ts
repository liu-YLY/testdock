import type { JsonValue } from '../contracts/index.ts';
import { DiffResourceError } from './diff-prepare.ts';
import type { DiffSnapshot, KeyedArray } from './diff-prepare.ts';
import { ownValue, toPointer } from './pointer.ts';
import { DIFF_ENTRY_LIMIT, DIFF_REPORT_BYTE_LIMIT } from './types.ts';
import type { Difference, DifferenceKind } from './types.ts';

/** Decode the library delta; the exported result is readable evidence, not a patch. */
export function decodeDiff(delta: unknown, left: DiffSnapshot, right: DiffSnapshot, keyed: KeyedArray | undefined, metadataBytes = 0) {
  const differences: Difference[] = []; let bytes = metadataBytes;
  function add(kind: DifferenceKind, leftPath: string[] | null, rightPath: string[] | null) {
    const before = leftPath === null ? undefined : ownValue(left.original, leftPath).value;
    const after = rightPath === null ? undefined : ownValue(right.original, rightPath).value;
    const entry: Difference = { kind, leftPath: leftPath === null ? null : toPointer(leftPath), rightPath: rightPath === null ? null : toPointer(rightPath), ...(before === undefined ? {} : { before }), ...(after === undefined ? {} : { after }) };
    bytes += new TextEncoder().encode(JSON.stringify(entry)).byteLength + 1;
    if (differences.length >= DIFF_ENTRY_LIMIT || bytes > DIFF_REPORT_BYTE_LIMIT) throw new DiffResourceError(`差异输出超过 ${DIFF_ENTRY_LIMIT} 项或 8 MiB 上限；以下仅为部分结果。`);
    differences.push(entry);
  }
  function walk(current: unknown, l: JsonValue | undefined, r: JsonValue | undefined, lp: string[], rp: string[]) {
    if (current === undefined) return;
    if (Array.isArray(current)) {
      if (current.length === 1) add('added', null, rp);
      else if (current.length === 2) add('modified', lp, rp);
      else if (current[2] === 0) add('removed', lp, null);
      else throw new Error('无法解码差异类别。');
      return;
    }
    if (!current || typeof current !== 'object') throw new Error('差异引擎返回了无法识别的结果。');
    const record = current as Record<string, unknown>;
    if (Array.isArray(l) && Array.isArray(r) && record._t === 'a') {
      const leftIndices = left.arrayIndices.get(l)!; const rightIndices = right.arrayIndices.get(r)!;
      const removed = new Set<number>(); const additions = new Set<number>(); const moved = new Map<number, number>();
      const keyedHere = keyed && toPointer(lp) === toPointer(keyed.path) && toPointer(rp) === toPointer(keyed.path);
      for (const [key, change] of Object.entries(record)) {
        if (key === '_t' || !Array.isArray(change)) continue;
        if (key.startsWith('_')) {
          const index = Number(key.slice(1)); removed.add(index);
          if (change[2] === 3) {
            const target = Number(change[1]); moved.set(index, target);
            if (!keyedHere) add('moved', [...lp, String(leftIndices[index])], [...rp, String(rightIndices[target])]);
          } else if (change[2] === 0) add('removed', [...lp, String(leftIndices[index])], null);
        } else if (change.length === 1) additions.add(Number(key));
      }
      if (keyedHere) {
        for (const [identity, item] of keyed.left) {
          const target = keyed.right.get(identity);
          if (target && item.index !== target.index) add('moved', [...lp, String(item.index)], [...rp, String(target.index)]);
        }
      }
      const matched = new Map<number, number>();
      for (const [index, target] of moved) matched.set(target, index);
      const availableLeft = l.map((_, index) => index).filter((index) => !removed.has(index));
      const moveTargets = new Set(moved.values());
      const availableRight = r.map((_, index) => index).filter((index) => !additions.has(index) && !moveTargets.has(index));
      availableRight.forEach((index, order) => { const from = availableLeft[order]; if (from !== undefined) matched.set(index, from); });
      for (const [key, change] of Object.entries(record)) {
        if (key.startsWith('_')) continue;
        const target = Number(key);
        if (additions.has(target)) add('added', null, [...rp, String(rightIndices[target])]);
        else {
          const from = matched.get(target);
          if (from === undefined) throw new Error('差异结果缺少数组来源索引。');
          walk(change, l[from], r[target], [...lp, String(leftIndices[from])], [...rp, String(rightIndices[target])]);
        }
      }
      return;
    }
    for (const [encodedKey, change] of Object.entries(record)) {
      if (!encodedKey.startsWith('k:')) throw new Error('差异结果包含未编码的对象字段。');
      const key = encodedKey.slice(2);
      const lChild = l && typeof l === 'object' && Object.hasOwn(l, encodedKey) ? (l as Record<string, JsonValue>)[encodedKey] : undefined;
      const rChild = r && typeof r === 'object' && Object.hasOwn(r, encodedKey) ? (r as Record<string, JsonValue>)[encodedKey] : undefined;
      walk(change, lChild, rChild, [...lp, key], [...rp, key]);
    }
  }
  try {
    if (bytes > DIFF_REPORT_BYTE_LIMIT) throw new DiffResourceError('报告元数据超过 8 MiB 输出上限。');
    walk(delta, left.value, right.value, [], []); return { differences, complete: true as const };
  }
  catch (cause) {
    if (cause instanceof DiffResourceError) return { differences, complete: false as const, message: cause.message };
    throw cause;
  }
}
