import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { CONFIG } from '../constants/config';
import { SecureStorage } from '../utils/secureStorage';
import { deviceHeaders } from '../utils/deviceContext';
import { normalizeApiError } from '../utils/apiError';
import { diagnosticPath, recordDiagnostic } from '../utils/diagnostics';

export const api = axios.create({
  baseURL: CONFIG.API_BASE_URL,
  timeout: CONFIG.REQUEST_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'X-Client-Platform': 'offfline-mobile',
  },
});

let onUnauthorizedCallback: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorizedCallback = fn;
}

// Request Interceptor: Attach Bearer token synchronously from memory cache (0.00ms)
api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    if (CONFIG.API_BASE_URL) {
      config.baseURL = CONFIG.API_BASE_URL;
    }
    if (!config.timeout && CONFIG.REQUEST_TIMEOUT_MS) {
      config.timeout = CONFIG.REQUEST_TIMEOUT_MS;
    }
    try {
      const token = SecureStorage.getCachedToken() || (await SecureStorage.getToken());
      if (token) config.headers.Authorization = `Bearer ${token}`;
    } catch (e) {}
    try {
      // Operator device details, shown only on this plant's own web dashboard.
      const extra = await deviceHeaders(); // memoised after first call
      Object.entries(extra).forEach(([k, v]) => config.headers.set(k, v));
    } catch (e) {}
    return config;
  },
  (error) => Promise.reject(error)
);

const RETRY_BACKOFF_MS = 400;

function isRetryableGet(error: AxiosError, request: { method?: string; _netRetry?: boolean; signal?: { aborted?: boolean } | null }): boolean {
  if (request._netRetry || axios.isCancel(error) || request.signal?.aborted) return false;
  if (String(request.method || 'get').toLowerCase() !== 'get') return false;
  const status = error.response?.status;
  if (status === undefined) return true; // network error or timeout
  return status >= 500 && status <= 599;
}

const publicAuthRoutes = new Set([
  '/auth/login', '/auth/register', '/auth/otp', '/auth/otp/verify',
  '/auth/password/forgot', '/auth/password/reset', '/auth/refresh', '/auth/logout',
]);

let refreshInFlight: { accessToken: string; promise: Promise<string | null> } | null = null;
let lastRotation: { from: string; to: string } | null = null;

export async function refreshSessionToken(): Promise<string | null> {
  const accessToken = SecureStorage.getCachedToken() || (await SecureStorage.getToken());
  if (!accessToken) return null;
  if (refreshInFlight?.accessToken !== accessToken) {
    const renewal = {
      accessToken,
      promise: renewAccessToken(accessToken).finally(() => {
        if (refreshInFlight === renewal) refreshInFlight = null;
      }),
    };
    refreshInFlight = renewal;
  }
  return refreshInFlight.promise;
}

async function renewAccessToken(accessToken: string): Promise<string | null> {
  const refreshToken = await SecureStorage.getRefreshToken();
  if (SecureStorage.getCachedToken() !== accessToken) return null;

  if (refreshToken) {
    try {
      const { data } = await axios.post(
        `${CONFIG.API_BASE_URL}/auth/refresh`,
        { refresh_token: refreshToken },
        { timeout: CONFIG.REQUEST_TIMEOUT_MS, headers: await deviceHeaders().catch(() => ({})) },
      );
      if (SecureStorage.getCachedToken() !== accessToken) return null;
      const nextToken = data?.token;
      const nextRefresh = data?.refresh_token || data?.refreshToken;
      if (!nextToken || !nextRefresh) throw new Error('Invalid session refresh response.');
      await Promise.all([
        SecureStorage.setToken(nextToken),
        SecureStorage.setRefreshToken(nextRefresh),
      ]);
      lastRotation = { from: accessToken, to: nextToken };
      return nextToken;
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (!status || ![400, 401, 403].includes(status)) throw err;
    }
  }

  if (SecureStorage.getCachedToken() === accessToken) {
    await SecureStorage.clearSession();
    onUnauthorizedCallback?.();
  }
  return null;
}

// Records every call (method, path, status, time, server message) for the Diagnostics screen.
const startedAt = new WeakMap<object, number>();
api.interceptors.request.use((config) => {
  startedAt.set(config, Date.now());
  return config;
});
api.interceptors.response.use(
  (response) => {
    recordDiagnostic({
      at: Date.now(),
      method: String(response.config?.method || 'get').toUpperCase(),
      path: diagnosticPath(response.config?.url),
      status: response.status,
      ms: startedAt.has(response.config) ? Date.now() - (startedAt.get(response.config) as number) : null,
      detail: '',
    });
    return response;
  },
  (error: AxiosError) => {
    const cfg = error.config;
    const data = error.response?.data as { code?: string; message?: string } | undefined;
    recordDiagnostic({
      at: Date.now(),
      method: String(cfg?.method || 'get').toUpperCase(),
      path: diagnosticPath(cfg?.url),
      status: error.response?.status ?? null,
      ms: cfg && startedAt.has(cfg) ? Date.now() - (startedAt.get(cfg) as number) : null,
      detail: [data?.code, data?.message || error.message].filter(Boolean).join(': ').slice(0, 200),
    });
    return Promise.reject(error);
  },
);

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const request = error.config as (InternalAxiosRequestConfig & { _retry?: boolean; _netRetry?: boolean }) | undefined;
    (error as AxiosError & { normalizedError?: ReturnType<typeof normalizeApiError> }).normalizedError =
      normalizeApiError(error);

    // One short-backoff retry for idempotent GETs on network errors, timeouts and 5xx. Never for writes,
    // and never when the caller cancelled the request.
    if (request && isRetryableGet(error, request)) {
      request._netRetry = true;
      await new Promise((resolve) => setTimeout(resolve, RETRY_BACKOFF_MS));
      return api(request);
    }

    if (error.response?.status !== 401 || !request || request._retry || publicAuthRoutes.has(request.url || '')) {
      return Promise.reject(error);
    }

    const accessToken = String(request.headers.Authorization || '').replace(/^Bearer /, '');
    const currentToken = SecureStorage.getCachedToken();
    if (!accessToken) return Promise.reject(error);

    request._retry = true;
    if (accessToken !== currentToken) {
      if (lastRotation?.from !== accessToken || lastRotation.to !== currentToken) return Promise.reject(error);
      request.headers.Authorization = `Bearer ${currentToken}`;
      return api(request);
    }
    if (refreshInFlight?.accessToken !== accessToken) {
      const renewal = {
        accessToken,
        promise: renewAccessToken(accessToken).finally(() => {
          if (refreshInFlight === renewal) refreshInFlight = null;
        }),
      };
      refreshInFlight = renewal;
    }
    const token = await refreshInFlight.promise;
    if (!token || SecureStorage.getCachedToken() !== token) return Promise.reject(error);
    request.headers.Authorization = `Bearer ${token}`;
    return api(request);
  },
);

export default api;
