import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CONFIG } from '../constants/config';

/**
 * Identifies this install to the backend so the plant's web dashboard can show
 * which phone (operator device) made each scan. Sent as headers on every request:
 *   X-App-Version, X-Device-Id, X-Device-Model
 * The backend only shows these details to the plant that owns the scans and admins.
 */
const DEVICE_ID_KEY = 'offfline_device_id';
let cachedDeviceId: string | null = null;
let loading: Promise<string> | null = null;

function randomId(): string {
  const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${Platform.OS}-${Date.now().toString(36)}-${hex()}${hex()}${hex()}`;
}

export async function getDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;
  if (!loading) {
    loading = (async () => {
      let id: string | null = null;
      try {
        id = await AsyncStorage.getItem(DEVICE_ID_KEY);
      } catch {}
      if (!id) {
        id = randomId();
        try {
          await AsyncStorage.setItem(DEVICE_ID_KEY, id);
        } catch {}
      }
      cachedDeviceId = id;
      return id;
    })();
  }
  return loading;
}

export function getDeviceModel(): string {
  const c: any = (Platform as any).constants || {};
  if (Platform.OS === 'android') {
    const brand = String(c.Brand || c.Manufacturer || '').trim();
    const model = String(c.Model || '').trim();
    return `${brand} ${model}`.trim() || 'Android device';
  }
  if (Platform.OS === 'ios') {
    return `${c.interfaceIdiom === 'pad' ? 'iPad' : 'iPhone'} (iOS ${Platform.Version})`;
  }
  return Platform.OS;
}

let cachedHeaders: Record<string, string> | null = null;

/** Device headers are static for an install, so they are built once and reused for every request. */
export async function deviceHeaders(): Promise<Record<string, string>> {
  if (cachedHeaders) return cachedHeaders;
  cachedHeaders = await buildDeviceHeaders();
  return cachedHeaders;
}

async function buildDeviceHeaders(): Promise<Record<string, string>> {
  return {
    'X-Client-Platform': 'offfline-mobile',
    'X-App-Version': CONFIG.APP_VERSION,
    'X-Device-Id': await getDeviceId(),
    'X-Device-Model': getDeviceModel(),
  };
}
