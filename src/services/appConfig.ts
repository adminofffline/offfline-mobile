import { useEffect, useState } from 'react';
import api from '../api/client';
import apiCache from '../api/cache';
import { normalizeApiError } from '../utils/apiError';

export interface BackendLocation {
  city: string;
  state?: string;
  tier?: string;
  zones?: string[];
}

export interface RuntimeConfig {
  pricePerCan: number | null;
  plantRatePerCan: number | null;
  distributorRatePerCan: number | null;
  platformFeePercentage: number | null;
  settlementTime: string | null;
  settlementAutoEnabled: boolean | null;
  features: Record<string, boolean>;
  locations: BackendLocation[];
  loadedAt: number | null;
  error: string | null;
}

const INITIAL_CONFIG: RuntimeConfig = {
  pricePerCan: null,
  plantRatePerCan: null,
  distributorRatePerCan: null,
  platformFeePercentage: null,
  settlementTime: null,
  settlementAutoEnabled: null,
  features: {},
  locations: [],
  loadedAt: null,
  error: null,
};

let currentConfig: RuntimeConfig = { ...INITIAL_CONFIG };
const listeners = new Set<(cfg: RuntimeConfig) => void>();

function emitConfig() {
  for (const listener of listeners) {
    try {
      listener(currentConfig);
    } catch {}
  }
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function getRuntimeConfig(): RuntimeConfig {
  return currentConfig;
}

export function clearRuntimeConfig(): void {
  currentConfig = { ...INITIAL_CONFIG };
  apiCache.invalidate('runtime_config');
  emitConfig();
}

export async function refreshRuntimeConfig(force = false): Promise<RuntimeConfig> {
  if (!force && currentConfig.loadedAt && Date.now() - currentConfig.loadedAt < 60_000) {
    return currentConfig;
  }

  return apiCache.deduplicate('runtime_config_fetch', async () => {
    try {
      const [pricingRes, healthRes, locationsRes] = await Promise.all([
        api.get('/public/pricing'),
        api.get('/public/health').catch(() => null),
        api.get('/public/locations').catch(() => null),
      ]);

      const settings = pricingRes?.data?.settings || {};
      const pricePerCan = toFiniteNumber(settings.price_per_can ?? pricingRes?.data?.price_per_can);
      const plantRatePerCan = toFiniteNumber(settings.plant_rate_per_can);
      const distributorRatePerCan = toFiniteNumber(settings.distributor_rate_per_can);
      const platformFeePercentage = toFiniteNumber(settings.platform_fee_percentage);

      const locations: BackendLocation[] = Array.isArray(locationsRes?.data?.locations)
        ? locationsRes!.data.locations
        : currentConfig.locations;

      const features: Record<string, boolean> =
        healthRes?.data?.features && typeof healthRes.data.features === 'object'
          ? healthRes.data.features
          : currentConfig.features;

      currentConfig = {
        pricePerCan,
        plantRatePerCan,
        distributorRatePerCan,
        platformFeePercentage,
        settlementTime: typeof settings.settlement_time === 'string' ? settings.settlement_time : null,
        settlementAutoEnabled:
          typeof settings.settlement_auto_enabled === 'boolean'
            ? settings.settlement_auto_enabled
            : null,
        features,
        locations,
        loadedAt: Date.now(),
        error: null,
      };
      emitConfig();
      return currentConfig;
    } catch (err) {
      const normalized = normalizeApiError(err);
      currentConfig = {
        ...currentConfig,
        error: normalized.message,
      };
      emitConfig();
      return currentConfig;
    }
  });
}

export function subscribeRuntimeConfig(listener: (cfg: RuntimeConfig) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useRuntimeConfig(autoLoad = true): RuntimeConfig {
  const [config, setConfig] = useState<RuntimeConfig>(currentConfig);

  useEffect(() => {
    const unsubscribe = subscribeRuntimeConfig(setConfig);
    if (autoLoad) {
      refreshRuntimeConfig(false);
    }
    return unsubscribe;
  }, [autoLoad]);

  return config;
}
