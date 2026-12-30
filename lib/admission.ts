// Process-wide budget. Avoid trusting arbitrary client-supplied proxy headers.
// A reverse proxy can add fair per-client limits across service replicas.
export function uploadBudget(capacity = 90, windowMs = 60_000) {
  const starts: number[] = [];
  return (now: number) => {
    while (starts.length && starts[0] <= now - windowMs) starts.shift();
    if (starts.length >= capacity) return false;
    starts.push(now);
    return true;
  };
}
