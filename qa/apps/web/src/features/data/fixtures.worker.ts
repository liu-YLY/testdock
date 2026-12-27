import { generateFixtures } from '../../../../../packages/fixtures/generate.ts';
import type { FixtureWorkerResponse } from '../../../../../packages/fixtures/types.ts';

interface WorkerMessage { kind: 'generate'; jobId: number; config: unknown }
const worker = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerMessage>) => void) | null;
  postMessage(message: FixtureWorkerResponse): void;
};

worker.onmessage = (event) => {
  const message = event.data;
  if (message.kind !== 'generate' || !Number.isSafeInteger(message.jobId) || message.jobId < 1) return;
  const { jobId } = message;
  void generateFixtures(message.config, {
    onProgress: (progress) => worker.postMessage({ kind: 'progress', jobId, progress }),
  }).then(
    (result) => worker.postMessage({ kind: 'result', jobId, result }),
    (error: unknown) => worker.postMessage({ kind: 'error', jobId, message: error instanceof Error ? error.message : '资料生成未完成。' }),
  );
};
