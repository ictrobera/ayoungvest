// Runs `fn` when the browser is idle (M0.3 bundle follow-up), e.g. to preload code the user will likely need
// soon without slowing the first render. Returns a cancel function.
export function whenIdle(fn: () => void, timeoutMs = 2_000): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(fn, { timeout: timeoutMs });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(fn, timeoutMs);
  return () => window.clearTimeout(id);
}
