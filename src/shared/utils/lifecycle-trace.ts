const MAX_TRACE_ENTRIES = 200;
const lifecycleTraces = new Map<string, string[]>();

/**
 * Records a NestJS request-lifecycle stage on the active HTTP request
 * and updates the bounded in-memory trace map keyed by requestId.
 */
export function recordLifecycleStage(req: any, stage: string): void {
  if (!req) return;
  if (!Array.isArray(req.lifecycleStages)) {
    req.lifecycleStages = [];
  }
  req.lifecycleStages.push(stage);

  const requestId: string | undefined =
    req.id || (req.headers && req.headers['x-request-id']);
  if (requestId) {
    if (!lifecycleTraces.has(requestId) && lifecycleTraces.size >= MAX_TRACE_ENTRIES) {
      const oldestKey = lifecycleTraces.keys().next().value;
      if (oldestKey) {
        lifecycleTraces.delete(oldestKey);
      }
    }
    lifecycleTraces.set(requestId, [...req.lifecycleStages]);
  }
}

/**
 * Retrieves the recorded lifecycle stages for a given X-Request-Id.
 */
export function getLifecycleTrace(requestId: string): string[] | undefined {
  const trace = lifecycleTraces.get(requestId);
  return trace ? [...trace] : undefined;
}
