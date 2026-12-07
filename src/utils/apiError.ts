import type { AxiosError } from 'axios';

export type ErrorCategory =
  | 'NETWORK'
  | 'TIMEOUT'
  | 'AUTH'
  | 'PERMISSION'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'VALIDATION'
  | 'PAYLOAD_TOO_LARGE'
  | 'RATE_LIMIT'
  | 'SERVER'
  | 'CRASH'
  | 'UNKNOWN';

export interface NormalizedApiError {
  status: number | null;
  code: string;
  message: string;
  fieldErrors: Record<string, string>;
  retryable: boolean;
  retryAfterMs?: number;
  correlationId?: string;
  category: ErrorCategory;
}

const SENSITIVE_KEY_RE = /(password|passwd|pin|otp|token|secret|authorization|cookie|upi_pin|cvv|key)/i;

const STATUS_DEFAULTS: Record<number, { code: string; message: string; category: ErrorCategory; retryable: boolean }> = {
  400: {
    code: 'BAD_REQUEST',
    message: 'The request could not be processed. Please check your input and try again.',
    category: 'VALIDATION',
    retryable: false,
  },
  401: {
    code: 'UNAUTHORIZED',
    message: 'Your session has expired. Please sign in again to continue.',
    category: 'AUTH',
    retryable: false,
  },
  403: {
    code: 'FORBIDDEN',
    message: 'You do not have permission to access this resource or perform this action.',
    category: 'PERMISSION',
    retryable: false,
  },
  404: {
    code: 'NOT_FOUND',
    message: 'The requested screen or record could not be found.',
    category: 'NOT_FOUND',
    retryable: false,
  },
  408: {
    code: 'REQUEST_TIMEOUT',
    message: 'The request timed out. Please check your connection and try again.',
    category: 'TIMEOUT',
    retryable: true,
  },
  409: {
    code: 'CONFLICT',
    message: 'This information has changed on the server. Refresh to see the latest update.',
    category: 'CONFLICT',
    retryable: false,
  },
  413: {
    code: 'PAYLOAD_TOO_LARGE',
    message: 'The selected file exceeds the maximum allowed size.',
    category: 'PAYLOAD_TOO_LARGE',
    retryable: false,
  },
  422: {
    code: 'VALIDATION_ERROR',
    message: 'Some fields require attention. Please review the highlighted inputs.',
    category: 'VALIDATION',
    retryable: false,
  },
  429: {
    code: 'RATE_LIMITED',
    message: 'Too many requests in a short time. Please wait a moment before trying again.',
    category: 'RATE_LIMIT',
    retryable: true,
  },
  500: {
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Something went wrong on our server. Please try again shortly.',
    category: 'SERVER',
    retryable: true,
  },
  502: {
    code: 'BAD_GATEWAY',
    message: 'Unable to reach the service gateway. Please try again in a moment.',
    category: 'SERVER',
    retryable: true,
  },
  503: {
    code: 'SERVICE_UNAVAILABLE',
    message: 'The service is temporarily unavailable for maintenance. Please try again soon.',
    category: 'SERVER',
    retryable: true,
  },
  504: {
    code: 'GATEWAY_TIMEOUT',
    message: 'The server took too long to respond. Please try again.',
    category: 'TIMEOUT',
    retryable: true,
  },
};

function sanitizeUserMessage(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  // Never leak raw stack traces, Mongo/Mongoose/SQL internals, JS runtime errors, or file paths
  if (
    /MongoServerError|MongooseError|CastError|ValidationError:|TypeError:|ReferenceError:|SyntaxError:|RangeError:|SQLITE_|Postgres|E11000|at\s+\S+\s+\(|ECONNREFUSED|ENOTFOUND|\/Users\/|\/app\//i.test(
      trimmed
    )
  ) {
    return fallback;
  }
  return trimmed.length > 240 ? `${trimmed.slice(0, 237)}...` : trimmed;
}

export function getRetryAfterMs(headers?: Record<string, unknown>): number | undefined {
  if (!headers) return undefined;
  const raw = headers['retry-after'] ?? headers['Retry-After'];
  if (raw === undefined || raw === null) return undefined;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 60000);
  }
  const dateMs = Date.parse(String(raw));
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, Math.min(dateMs - Date.now(), 60000));
  }
  return undefined;
}

export function normalizeApiError(error: unknown): NormalizedApiError {
  if (!error) {
    return {
      status: null,
      code: 'UNKNOWN_ERROR',
      message: 'An unexpected error occurred. Please try again.',
      fieldErrors: {},
      retryable: true,
      category: 'UNKNOWN',
    };
  }

  // Already normalized
  const maybeNormalized = error as Partial<NormalizedApiError> & { normalizedError?: NormalizedApiError };
  if (maybeNormalized.normalizedError) {
    return maybeNormalized.normalizedError;
  }
  if (typeof maybeNormalized.category === 'string' && typeof maybeNormalized.retryable === 'boolean' && 'fieldErrors' in maybeNormalized) {
    return maybeNormalized as NormalizedApiError;
  }

  const axiosErr = error as AxiosError<Record<string, any>>;
  const status = axiosErr.response?.status ?? null;
  const data = axiosErr.response?.data;
  const headers = axiosErr.response?.headers as Record<string, unknown> | undefined;

  const fieldErrors: Record<string, string> = {};
  if (data && typeof data === 'object') {
    const rawFields = data.fieldErrors || data.errors;
    if (Array.isArray(rawFields)) {
      for (const item of rawFields) {
        if (item?.field && item?.message) {
          fieldErrors[String(item.field)] = sanitizeUserMessage(item.message, 'Invalid value');
        }
      }
    } else if (rawFields && typeof rawFields === 'object') {
      for (const [k, v] of Object.entries(rawFields)) {
        if (typeof v === 'string') fieldErrors[k] = sanitizeUserMessage(v, 'Invalid value');
      }
    }
  }

  const correlationId =
    (headers?.['x-request-id'] as string | undefined) ||
    (headers?.['x-correlation-id'] as string | undefined) ||
    (typeof data?.requestId === 'string' ? data.requestId : undefined);

  // Network / timeout detection when no HTTP response was received
  if (!status) {
    const isTimeout =
      axiosErr.code === 'ECONNABORTED' ||
      axiosErr.code === 'ETIMEDOUT' ||
      /timeout/i.test(String(axiosErr.message || ''));
    if (isTimeout) {
      return {
        status: 408,
        code: 'REQUEST_TIMEOUT',
        message: STATUS_DEFAULTS[408].message,
        fieldErrors,
        retryable: true,
        correlationId,
        category: 'TIMEOUT',
      };
    }
    return {
      status: null,
      code: 'NETWORK_UNAVAILABLE',
      message: 'No internet connection or server unreachable. Please check your network and try again.',
      fieldErrors,
      retryable: true,
      correlationId,
      category: 'NETWORK',
    };
  }

  const def = STATUS_DEFAULTS[status] || {
    code: status >= 500 ? 'SERVER_ERROR' : 'REQUEST_ERROR',
    message: status >= 500
      ? 'Something went wrong on our server. Please try again.'
      : 'Unable to complete this request. Please try again.',
    category: (status >= 500 ? 'SERVER' : 'UNKNOWN') as ErrorCategory,
    retryable: status >= 500,
  };

  const backendCode = typeof data?.code === 'string' && data.code.trim() ? data.code.trim() : def.code;
  const backendMsg = sanitizeUserMessage(data?.message || data?.error, def.message);
  const retryAfterMs = status === 429 ? getRetryAfterMs(headers) : undefined;

  return {
    status,
    code: backendCode,
    message: backendMsg,
    fieldErrors,
    retryable: def.retryable,
    retryAfterMs,
    correlationId,
    category: def.category,
  };
}

export function sanitizeForLog(input: unknown, depth = 0): unknown {
  if (depth > 3 || input === null || input === undefined) return input;
  if (typeof input === 'string') {
    return input.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]');
  }
  if (Array.isArray(input)) {
    return input.slice(0, 10).map((v) => sanitizeForLog(v, depth + 1));
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeForLog(v, depth + 1);
      }
    }
    return out;
  }
  return input;
}

const recentReportTimestamps = new Map<string, number>();

export function reportAppError(
  context: { screen?: string; endpoint?: string; category?: ErrorCategory },
  error: unknown
): NormalizedApiError {
  const normalized = normalizeApiError(error);
  const dedupeKey = `${context.screen || ''}|${context.endpoint || ''}|${normalized.code}|${normalized.status ?? 'net'}`;
  const now = Date.now();
  const last = recentReportTimestamps.get(dedupeKey) || 0;

  // Deduplicate identical error reports within 5 seconds
  if (now - last > 5000) {
    recentReportTimestamps.set(dedupeKey, now);
    if (__DEV__) {
      console.warn('[OffflineError]', {
        category: context.category || normalized.category,
        screen: context.screen || 'unknown',
        endpoint: context.endpoint || 'n/a',
        status: normalized.status,
        code: normalized.code,
        correlationId: normalized.correlationId,
      });
    }
  }
  return normalized;
}
