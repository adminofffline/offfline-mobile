import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { CONFIG } from '../constants/config';
import { SecureStorage } from '../utils/secureStorage';
import { deviceHeaders } from '../utils/deviceContext';
import { normalizeApiError } from '../utils/apiError';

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
      const extra = await deviceHeaders();
      Object.entries(extra).forEach(([k, v]) => config.headers.set(k, v));
    } catch (e) {}
    return config;
  },
  (error) => Promise.reject(error)
);

const publicAuthRoutes = new Set([
  '/auth/login', '/auth/register', '/auth/send-otp', '/auth/verify-otp',
  '/auth/forgot-password', '/auth/reset-password', '/auth/refresh-token', '/auth/logout',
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
        `${CONFIG.API_BASE_URL}/auth/refresh-token`,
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

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const request = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    (error as AxiosError & { normalizedError?: ReturnType<typeof normalizeApiError> }).normalizedError =
      normalizeApiError(error);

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
