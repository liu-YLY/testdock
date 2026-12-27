import { formatJson } from '../../../../../packages/json-engine/format.ts';
import { compareJson } from '../../../../../packages/json-engine/diff.ts';
import { validateJsonSchema } from '../../../../../packages/json-engine/schema.ts';
import type { JsonTaskResult, JsonWorkerRequest, JsonWorkerResponse } from '../../../../../packages/json-engine/types.ts';

const worker = self as unknown as {
  onmessage: ((event: MessageEvent<JsonWorkerRequest>) => void) | null;
  postMessage(message: JsonWorkerResponse): void;
};
worker.onmessage = ({ data }) => {
  if (!Number.isSafeInteger(data.jobId) || data.jobId < 1) return;
  let result: JsonTaskResult;
  try {
    const task = data.task;
    result = task.kind === 'format' ? formatJson(task.data, task.indent) : task.kind === 'schema'
      ? validateJsonSchema(task.data, task.schema, task.draft)
      : compareJson(task.left, task.right, task.options);
  } catch {
    result = { status: 'incomplete', reason: 'internal', message: '隔离计算未完成，未生成通过或相同结论。' };
  }
  worker.postMessage({ jobId: data.jobId, result });
};
