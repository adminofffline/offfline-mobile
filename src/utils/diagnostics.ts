/**
 * In-memory trail of the app's recent API calls, shown on the Diagnostics screen so a problem on a
 * real phone can be read off the screen instead of needing a cable. Nothing here is persisted or
 * sent anywhere, and no tokens, request bodies or response bodies are kept.
 */
export interface DiagnosticEntry {
  at: number;
  method: string;
  path: string;
  status: number | null;
  ms: number | null;
  /** Server code/message for a failure, or the network error text; empty on success. */
  detail: string;
}

const MAX_ENTRIES = 40;
const entries: DiagnosticEntry[] = [];
const listeners = new Set<() => void>();

export function recordDiagnostic(entry: DiagnosticEntry) {
  entries.unshift(entry);
  if (entries.length > MAX_ENTRIES) entries.length = MAX_ENTRIES;
  listeners.forEach((l) => {
    try {
      l();
    } catch {}
  });
}

export function getDiagnostics(): DiagnosticEntry[] {
  return entries.slice();
}

export function subscribeDiagnostics(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Query strings can carry ids; keep only the path and the parameter names. */
export function diagnosticPath(url: string | undefined): string {
  if (!url) return '';
  const [path, query] = url.split('?');
  if (!query) return path;
  const names = query.split('&').map((p) => p.split('=')[0]).filter(Boolean);
  return names.length ? `${path}?${names.join('&')}` : path;
}
