import api from './client';
import type { BootstrapPayload, BootstrapSectionName } from '../types/bootstrap';

export interface BootstrapResult {
  /** True when the server answered 304: the caller's copy is current. */
  notModified: boolean;
  data: BootstrapPayload | null;
  etag: string | null;
}

/**
 * GET /bootstrap — everything role-specific the app needs for its first screen, in one call.
 * Pass the previous ETag to revalidate cheaply (304 carries no body).
 */
export async function fetchBootstrap(options?: { etag?: string | null; include?: BootstrapSectionName[] }): Promise<BootstrapResult> {
  const headers: Record<string, string> = {};
  if (options?.etag) headers['If-None-Match'] = options.etag;
  const res = await api.get('/bootstrap', {
    headers,
    params: options?.include?.length ? { include: options.include.join(',') } : undefined,
    validateStatus: (status) => (status >= 200 && status < 300) || status === 304,
  });
  if (res.status === 304) return { notModified: true, data: null, etag: options?.etag ?? null };
  const etag = (res.headers?.etag as string | undefined) ?? null;
  return { notModified: false, data: res.data as BootstrapPayload, etag };
}

/** GET /bootstrap/version — just the version hash, for cheap checks. */
export async function fetchBootstrapVersion(): Promise<string | null> {
  const res = await api.get('/bootstrap/version');
  return res.data?.version ?? null;
}
