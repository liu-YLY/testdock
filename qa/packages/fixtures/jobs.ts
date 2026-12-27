/** Cancellation invalidates the current ID even if an old Worker message is already queued. */
export function createFixtureJobGate() {
  let nextId = 0;
  let active: number | null = null;
  return {
    start(): number { active = ++nextId; return active; },
    cancel(): void { active = null; },
    isCurrent(jobId: number): boolean { return active === jobId; },
    finish(jobId: number): boolean {
      if (active !== jobId) return false;
      active = null;
      return true;
    },
  };
}
