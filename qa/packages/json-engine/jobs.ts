import { JOB_TIMEOUT_MS } from './types.ts';
import type { IncompleteResult, JsonTask, JsonTaskResult, JsonWorkerRequest, JsonWorkerResponse } from './types.ts';

export interface JsonComputeWorker {
  onmessage: ((event: MessageEvent<JsonWorkerResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: JsonWorkerRequest): void;
  terminate(): void;
}
export interface JsonJobEnvironment {
  createWorker(): JsonComputeWorker;
  now?: () => number;
  setTimer?: (callback: () => void, delay: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  isPrivateEpochCurrent(epoch: number): boolean;
}
export interface JsonJobOptions {
  private: boolean;
  epoch: number;
  onResult(result: JsonTaskResult): void;
}

/** One disposable, external-URL worker per job. No main-thread evaluation fallback. */
export function createJsonJobClient(environment: JsonJobEnvironment) {
  const now = environment.now ?? (() => performance.now());
  const setTimer = environment.setTimer ?? ((callback: () => void, delay: number) => setTimeout(callback, delay));
  const clearTimer = environment.clearTimer ?? ((timer: unknown) => clearTimeout(timer as ReturnType<typeof setTimeout>));
  let sequence = 0;
  let active: { id: number; deadline: number; worker: JsonComputeWorker; timer: unknown; options: JsonJobOptions } | null = null;
  const stop = () => {
    if (!active) return;
    const old = active; active = null;
    clearTimer(old.timer); old.worker.terminate();
  };
  function finish(id: number, result: JsonTaskResult): void {
    if (!active || active.id !== id) return;
    const { deadline, options } = active;
    // A queued response cannot win against a late timer or a session reset.
    if (options.private && !environment.isPrivateEpochCurrent(options.epoch)) { stop(); return; }
    if (now() >= deadline) result = { status: 'incomplete', reason: 'timeout', message: '超过 5 秒墙钟时限；计算 Worker 已终止。' };
    stop(); options.onResult(result);
  }
  return {
    start(task: JsonTask, options: JsonJobOptions): number {
      stop();
      const id = ++sequence; const deadline = now() + JOB_TIMEOUT_MS;
      try {
        const worker = environment.createWorker();
        active = { id, deadline, worker, timer: null, options };
        active.timer = setTimer(() => finish(id, { status: 'incomplete', reason: 'timeout', message: '超过 5 秒墙钟时限；计算 Worker 已终止。' }), Math.max(0, deadline - now()));
        worker.onmessage = ({ data }) => { if (data.jobId === id) finish(id, data.result); };
        worker.onerror = () => finish(id, { status: 'incomplete', reason: 'internal', message: '无法完成隔离计算。请检查本站 Worker 资源与 CSP 配置。' });
        worker.postMessage({ jobId: id, task });
      } catch {
        stop();
        if (!options.private || environment.isPrivateEpochCurrent(options.epoch)) options.onResult({ status: 'incomplete', reason: 'internal', message: '无法启动或发送到隔离计算 Worker。未在主页面执行用户 Schema。' });
      }
      return id;
    },
    cancel(publish = true): void {
      if (!active) return;
      const { options } = active;
      stop();
      const result: IncompleteResult = { status: 'incomplete', reason: 'canceled', message: '任务已取消；计算 Worker 已终止。' };
      if (publish && (!options.private || environment.isPrivateEpochCurrent(options.epoch))) options.onResult(result);
    },
    isRunning(): boolean { return active !== null; },
  };
}
export type JsonJobClient = ReturnType<typeof createJsonJobClient>;
