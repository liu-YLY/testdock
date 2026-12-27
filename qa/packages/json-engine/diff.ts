import { create } from 'jsondiffpatch';
import { decodeDiff } from './diff-decode.ts';
import { DiffResourceError, jsonEqual, prepareDiff } from './diff-prepare.ts';
import { parseStrictJson } from './parse.ts';
import { JSON_TOOL_VERSION, NUMBER_NOTICE } from './types.ts';
import type { DiffOptions, DiffReport, DiffResult } from './types.ts';

export function compareJson(leftText: string, rightText: string, options: DiffOptions = { ignore: [] }): DiffResult {
  const left = parseStrictJson(leftText); const right = parseStrictJson(rightText);
  for (const [input, parsed] of [['left', left], ['right', right]] as const) {
    if (!parsed.ok) return parsed.issue.kind === 'resource'
      ? { status: 'incomplete', reason: 'resource', message: parsed.issue.message, input, issue: parsed.issue }
      : { status: 'json_error', input, issue: parsed.issue };
  }
  if (!left.ok || !right.ok) throw new Error('Unreachable parse result');
  let prepared: ReturnType<typeof prepareDiff>;
  try { prepared = prepareDiff(left.value, right.value, options); }
  catch (cause) {
    const message = cause instanceof Error ? cause.message : '比较条件无效。';
    return cause instanceof DiffResourceError ? { status: 'incomplete', reason: 'resource', message } : { status: 'config_error', message };
  }
  try {
    const engine = create({
      arrays: { detectMove: true, includeValueOnMove: false },
      // Identity hashes exist ONLY for objects in the configured array.
      // All other object arrays keep position matching, including nested id fields.
      objectHash: (item, index) => prepared.left.hashes.get(item) ?? prepared.right.hashes.get(item) ?? `position:${index}`,
    });
    const delta = engine.diff(prepared.left.value, prepared.right.value);
    const report: DiffReport = {
      tool: { name: 'local', version: JSON_TOOL_VERSION, engine: 'jsondiffpatch 0.7.7', numberPrecision: NUMBER_NOTICE },
      conditions: structuredClone(options), ignores: prepared.ignores,
      differences: [], complete: false, outcome: 'incomplete',
    };
    const metadataBytes = new TextEncoder().encode(JSON.stringify(report)).byteLength;
    const decoded = decodeDiff(delta, prepared.left, prepared.right, prepared.keyed, metadataBytes);
    const outcome = !decoded.complete ? 'incomplete' : decoded.differences.length ? 'changed' : jsonEqual(left.value, right.value) ? 'identical' : 'equal_under_ignore';
    report.differences = decoded.differences; report.complete = decoded.complete; report.outcome = outcome;
    if (!decoded.complete) return { status: 'incomplete', reason: 'resource', message: decoded.message, report };
    return { status: outcome as 'identical' | 'equal_under_ignore' | 'changed', report };
  } catch {
    return { status: 'incomplete', reason: 'internal', message: '差异引擎或结果解码未完成，未给出相同或完整结论。' };
  }
}
