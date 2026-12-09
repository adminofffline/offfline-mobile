import axios from 'axios';
import apiCache from '../api/cache';
import { Platform } from 'react-native';
import { setScanGpsLimits } from '../utils/scanGpsFix';
import { setScanFrameLimits } from '../utils/scanFrameGate';

export interface RuntimeValidationRules {
  minPasswordLength?: number;
  [key: string]: any;
}

export interface AppRuntimeConfig {
  API_BASE_URL: string;
  BACKEND_ORIGIN: string;
  APP_NAME: string;
  APP_VERSION: string;
  PLATFORM: typeof Platform.OS;
  SCAN_DEBOUNCE_MS: number;
  REQUEST_TIMEOUT_MS: number;
  SCAN_FIX_MAX_AGE_MS: number;
  SCAN_FIX_MAX_ACCURACY_M: number;
  FRAME_COOLDOWN_MS: number;
  MAX_CONCURRENT_SCANS: number;
  PRICE_PER_CAN: number | null;
  DISTRIBUTOR_RATE_PER_CAN: number | null;
  PLANT_RATE_PER_CAN: number | null;
  PLATFORM_FEE_PERCENTAGE: number | null;
  SETTLEMENT_TIME: string | null;
  SETTLEMENT_HOUR: number | null;
  SETTLEMENT_MINUTE: number | null;
  SETTLEMENT_AUTO_ENABLED: boolean | null;
  MAINTENANCE_MODE: boolean;
  MIN_SUPPORTED_VERSION: string | null;
  FEATURE_FLAGS: Record<string, boolean>;
  VALIDATION_RULES: RuntimeValidationRules;
}

const trimTrailingSlash = (url: string) => url.replace(/\/+$/, '');

const envOrigin = String(process.env.EXPO_PUBLIC_BACKEND_ORIGIN || '').trim();
const envApiBaseUrl = String(process.env.EXPO_PUBLIC_API_BASE_URL || '').trim();
const envTimeoutMs = Number(process.env.EXPO_PUBLIC_REQUEST_TIMEOUT_MS);
const DEFAULT_REQUEST_TIMEOUT_MS = Number.isFinite(envTimeoutMs) && envTimeoutMs > 0 ? envTimeoutMs : 8000;

// Production is the fallback so a build made without a .env never ships an empty API URL.
const PRODUCTION_ORIGIN = 'https://api.offfline.in';

const initialOrigin = envOrigin
  ? trimTrailingSlash(envOrigin)
  : envApiBaseUrl
    ? trimTrailingSlash(envApiBaseUrl).replace(/\/api(\/v1)?$/i, '')
    : PRODUCTION_ORIGIN;

const initialApiBaseUrl = envApiBaseUrl
  ? trimTrailingSlash(envApiBaseUrl)
  : initialOrigin
    ? `${initialOrigin}/api/v1`
    : '';

export const CONFIG: AppRuntimeConfig = {
  API_BASE_URL: initialApiBaseUrl,
  BACKEND_ORIGIN: initialOrigin,
  APP_NAME: 'Offfline',
  APP_VERSION: '1.0.0',
  PLATFORM: Platform.OS,
  SCAN_DEBOUNCE_MS: 1200,
  REQUEST_TIMEOUT_MS: DEFAULT_REQUEST_TIMEOUT_MS,
  SCAN_FIX_MAX_AGE_MS: 60000,
  SCAN_FIX_MAX_ACCURACY_M: 200,
  FRAME_COOLDOWN_MS: 2500,
  MAX_CONCURRENT_SCANS: 3,
  PRICE_PER_CAN: null,
  DISTRIBUTOR_RATE_PER_CAN: null,
  PLANT_RATE_PER_CAN: null,
  PLATFORM_FEE_PERCENTAGE: null,
  SETTLEMENT_TIME: null,
  SETTLEMENT_HOUR: null,
  SETTLEMENT_MINUTE: null,
  SETTLEMENT_AUTO_ENABLED: null,
  MAINTENANCE_MODE: false,
  MIN_SUPPORTED_VERSION: null,
  FEATURE_FLAGS: {},
  VALIDATION_RULES: {},
};

type ConfigListener = (config: AppRuntimeConfig) => void;
const listeners = new Set<ConfigListener>();
let hydrationInFlight: Promise<AppRuntimeConfig> | null = null;

export function subscribeConfigChanges(listener: ConfigListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyListeners() {
  listeners.forEach((listener) => {
    try {
      listener(CONFIG);
    } catch {}
  });
}

export function isFeatureEnabled(flag: string, defaultValue = false): boolean {
  if (flag in CONFIG.FEATURE_FLAGS) {
    return Boolean(CONFIG.FEATURE_FLAGS[flag]);
  }
  return defaultValue;
}

function readPositiveNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

function readRate(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/[₹,\s]/g, ''));
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return null;
}

function extractConfigPayload(raw: any): Record<string, any> | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw.config ?? raw.data?.config ?? raw.settings ?? raw.data?.settings ?? raw.data ?? raw;
  return candidate && typeof candidate === 'object' ? candidate : null;
}

export function applyRuntimeConfig(rawPayload: unknown): boolean {
  const source = extractConfigPayload(rawPayload);
  if (!source) return false;

  let changed = false;

  const nextOrigin = source.BACKEND_ORIGIN ?? source.backendOrigin ?? source.backend_origin;
  if (typeof nextOrigin === 'string' && nextOrigin.trim()) {
    const normalized = trimTrailingSlash(nextOrigin.trim());
    if (normalized !== CONFIG.BACKEND_ORIGIN) {
      CONFIG.BACKEND_ORIGIN = normalized;
      changed = true;
    }
  }

  const nextApiUrl = source.API_BASE_URL ?? source.apiBaseUrl ?? source.api_base_url;
  if (typeof nextApiUrl === 'string' && nextApiUrl.trim()) {
    const normalized = trimTrailingSlash(nextApiUrl.trim());
    if (normalized !== CONFIG.API_BASE_URL) {
      CONFIG.API_BASE_URL = normalized;
      changed = true;
    }
  }

  const numericKeys: Array<[keyof Pick<
    AppRuntimeConfig,
    | 'REQUEST_TIMEOUT_MS'
    | 'SCAN_DEBOUNCE_MS'
    | 'SCAN_FIX_MAX_AGE_MS'
    | 'SCAN_FIX_MAX_ACCURACY_M'
    | 'FRAME_COOLDOWN_MS'
    | 'MAX_CONCURRENT_SCANS'
  >, string[]]> = [
    ['REQUEST_TIMEOUT_MS', ['REQUEST_TIMEOUT_MS', 'requestTimeoutMs', 'request_timeout_ms']],
    ['SCAN_DEBOUNCE_MS', ['SCAN_DEBOUNCE_MS', 'scanDebounceMs', 'scan_debounce_ms']],
    ['SCAN_FIX_MAX_AGE_MS', ['SCAN_FIX_MAX_AGE_MS', 'scanFixMaxAgeMs', 'scan_fix_max_age_ms']],
    ['SCAN_FIX_MAX_ACCURACY_M', ['SCAN_FIX_MAX_ACCURACY_M', 'scanFixMaxAccuracyM', 'scan_fix_max_accuracy_m']],
    ['FRAME_COOLDOWN_MS', ['FRAME_COOLDOWN_MS', 'frameCooldownMs', 'frame_cooldown_ms']],
    ['MAX_CONCURRENT_SCANS', ['MAX_CONCURRENT_SCANS', 'maxConcurrentScans', 'max_concurrent_scans']],
  ];

  for (const [targetKey, aliases] of numericKeys) {
    for (const alias of aliases) {
      const parsed = readPositiveNumber(source[alias]);
      if (parsed !== null && parsed !== CONFIG[targetKey]) {
        CONFIG[targetKey] = parsed;
        changed = true;
        break;
      }
    }
  }

  const pricing = (rawPayload as any)?.pricing ?? source.pricing ?? source.rates ?? (rawPayload as any)?.rates;

  const basePrice = readRate(
    (rawPayload as any)?.price_per_can
      ?? source.price_per_can
      ?? source.pricePerCan
      ?? pricing?.price_per_can
  );
  if (basePrice !== null && basePrice !== CONFIG.PRICE_PER_CAN) {
    CONFIG.PRICE_PER_CAN = basePrice;
    changed = true;
  }

  const distRate = readRate(
    source.DISTRIBUTOR_RATE_PER_CAN
      ?? source.distributorRatePerCan
      ?? source.distributor_rate_per_can
      ?? source.distributorRate
      ?? source.distributor_rate
      ?? pricing?.distributor_rate_per_can
      ?? pricing?.distributorRatePerCan
      ?? pricing?.distributor
  );
  if (distRate !== null && distRate !== CONFIG.DISTRIBUTOR_RATE_PER_CAN) {
    CONFIG.DISTRIBUTOR_RATE_PER_CAN = distRate;
    changed = true;
  }

  const plantRate = readRate(
    source.PLANT_RATE_PER_CAN
      ?? source.plantRatePerCan
      ?? source.plant_rate_per_can
      ?? source.plantRate
      ?? source.plant_rate
      ?? pricing?.plant_rate_per_can
      ?? pricing?.plantRatePerCan
      ?? pricing?.plant
  );
  if (plantRate !== null && plantRate !== CONFIG.PLANT_RATE_PER_CAN) {
    CONFIG.PLANT_RATE_PER_CAN = plantRate;
    changed = true;
  }

  const platformFee = readRate(
    source.platform_fee_percentage ?? source.platformFeePercentage
  );
  if (platformFee !== null && platformFee !== CONFIG.PLATFORM_FEE_PERCENTAGE) {
    CONFIG.PLATFORM_FEE_PERCENTAGE = platformFee;
    changed = true;
  }

  const settlementTime = source.settlement_time ?? (rawPayload as any)?.settlementTime;
  if (typeof settlementTime === 'string' && settlementTime.trim() && settlementTime !== CONFIG.SETTLEMENT_TIME) {
    CONFIG.SETTLEMENT_TIME = settlementTime.trim();
    changed = true;
  }

  const settlementHour = (rawPayload as any)?.settlementHour ?? source.settlementHour;
  if (typeof settlementHour === 'number' && Number.isFinite(settlementHour) && settlementHour !== CONFIG.SETTLEMENT_HOUR) {
    CONFIG.SETTLEMENT_HOUR = settlementHour;
    changed = true;
  }

  const settlementMinute = (rawPayload as any)?.settlementMinute ?? source.settlementMinute;
  if (typeof settlementMinute === 'number' && Number.isFinite(settlementMinute) && settlementMinute !== CONFIG.SETTLEMENT_MINUTE) {
    CONFIG.SETTLEMENT_MINUTE = settlementMinute;
    changed = true;
  }

  const settlementAuto = source.settlement_auto_enabled ?? (rawPayload as any)?.settlementAutoEnabled;
  if (typeof settlementAuto === 'boolean' && settlementAuto !== CONFIG.SETTLEMENT_AUTO_ENABLED) {
    CONFIG.SETTLEMENT_AUTO_ENABLED = settlementAuto;
    changed = true;
  }

  const maintenance = source.maintenanceMode ?? source.maintenance_mode ?? (rawPayload as any)?.maintenanceMode;
  if (typeof maintenance === 'boolean' && maintenance !== CONFIG.MAINTENANCE_MODE) {
    CONFIG.MAINTENANCE_MODE = maintenance;
    changed = true;
  }

  const minVersion = source.minSupportedVersion ?? source.min_supported_version ?? (rawPayload as any)?.minSupportedVersion;
  if (typeof minVersion === 'string' && minVersion.trim() && minVersion !== CONFIG.MIN_SUPPORTED_VERSION) {
    CONFIG.MIN_SUPPORTED_VERSION = minVersion.trim();
    changed = true;
  }

  const flags = (rawPayload as any)?.features ?? source.FEATURE_FLAGS ?? source.featureFlags ?? source.feature_flags ?? source.features;
  if (flags && typeof flags === 'object' && !Array.isArray(flags)) {
    const normalizedFlags: Record<string, boolean> = { ...CONFIG.FEATURE_FLAGS };
    Object.entries(flags).forEach(([k, v]) => {
      if (typeof v === 'boolean') normalizedFlags[k] = v;
    });
    CONFIG.FEATURE_FLAGS = normalizedFlags;
    changed = true;
  }

  const validation = source.VALIDATION_RULES ?? source.validationRules ?? source.validation_rules ?? source.validation;
  if (validation && typeof validation === 'object' && !Array.isArray(validation)) {
    CONFIG.VALIDATION_RULES = { ...CONFIG.VALIDATION_RULES, ...validation };
    changed = true;
  }

  if (changed) {
    setScanGpsLimits({
      maxAgeMs: CONFIG.SCAN_FIX_MAX_AGE_MS,
      maxAccuracyM: CONFIG.SCAN_FIX_MAX_ACCURACY_M,
    });
    setScanFrameLimits({
      cooldownMs: CONFIG.FRAME_COOLDOWN_MS,
      maxConcurrentScans: CONFIG.MAX_CONCURRENT_SCANS,
    });
    notifyListeners();
  }
  return changed;
}

export function clearAuthenticatedRuntimeConfig(): void {
  CONFIG.DISTRIBUTOR_RATE_PER_CAN = null;
  CONFIG.PLANT_RATE_PER_CAN = null;
  CONFIG.PLATFORM_FEE_PERCENTAGE = null;
  notifyListeners();
}

export async function hydrateRuntimeConfig(options?: {
  authToken?: string | null;
  endpoints?: string[];
}): Promise<AppRuntimeConfig> {
  if (!CONFIG.API_BASE_URL) {
    return CONFIG;
  }

  if (hydrationInFlight) {
    return hydrationInFlight;
  }

  // Pre-login config only (maintenance mode, minimum version). Pricing and feature flags come from the
  // authenticated /bootstrap, so there is no second pricing request here.
  const baseEndpoints = options?.endpoints ?? ['/health'];

  hydrationInFlight = (async () => {
    await Promise.all(
      baseEndpoints.map(async (endpoint) => {
        try {
          const url = endpoint.startsWith('http') ? endpoint : `${CONFIG.API_BASE_URL}${endpoint}`;
          const headers: Record<string, string> = { Accept: 'application/json' };
          if (options?.authToken) {
            headers.Authorization = `Bearer ${options.authToken}`;
          }
          // '/health' shares its cache key with clockService so the app fetches it once.
          const doGet = () => axios.get(url, { timeout: CONFIG.REQUEST_TIMEOUT_MS, headers });
          const res = endpoint === '/health'
            ? await apiCache.fetchWithCache('backend_clock', doGet, { ttlMs: 30000, tags: ['settlements', 'clock'] })
            : await doGet();
          applyRuntimeConfig(res.data);
        } catch {
          // Optional or auth-gated config endpoints fail safely without breaking startup.
        }
      })
    );
    return CONFIG;
  })().finally(() => {
    hydrationInFlight = null;
  });

  return hydrationInFlight;
}

export default CONFIG;
