import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';
import type { BootstrapPayload } from '../types/bootstrap';
import { joinPersisted, splitForPersistence } from './bootstrapShape';

/**
 * Persisted bootstrap cache, so a cold start renders from the last known role setup and then revalidates
 * (If-None-Match). Keyed by user id and bootstrap version. Never holds auth tokens or secrets, and no
 * dashboard data. Personal session details live in the keychain; the shared sections in AsyncStorage.
 */
const SERVICE = 'in.offfline.app.bootstrap';
const KEY_PREFIX = 'offfline_bootstrap:';

interface Pointer {
  userId: string;
  version: string;
  etag: string | null;
  session: unknown;
}

export interface CachedBootstrap {
  data: BootstrapPayload;
  etag: string | null;
  version: string;
}

const storageKey = (userId: string, version: string) => `${KEY_PREFIX}${userId}:${version}`;

async function readPointer(): Promise<Pointer | null> {
  try {
    const creds = await Keychain.getGenericPassword({ service: SERVICE });
    return creds && creds.password ? (JSON.parse(creds.password) as Pointer) : null;
  } catch {
    return null;
  }
}

export async function saveBootstrapCache(data: BootstrapPayload, etag: string | null): Promise<void> {
  try {
    const session: any = data.session;
    const userId = session && typeof session === 'object' ? String(session.id ?? session._id ?? '') : '';
    const version = data.version ? String(data.version) : '';
    if (!userId || !version) return;
    const { session: safeSession, shared } = splitForPersistence(data);
    const previous = await readPointer();
    await AsyncStorage.setItem(storageKey(userId, version), JSON.stringify(shared));
    await Keychain.setGenericPassword('bootstrap', JSON.stringify({ userId, version, etag, session: safeSession } as Pointer), { service: SERVICE });
    if (previous && (previous.userId !== userId || previous.version !== version)) {
      await AsyncStorage.removeItem(storageKey(previous.userId, previous.version)).catch(() => {});
    }
  } catch {
    // A cache write failing must never break the session.
  }
}

export async function loadBootstrapCache(): Promise<CachedBootstrap | null> {
  try {
    const pointer = await readPointer();
    if (!pointer?.userId || !pointer.version) return null;
    const raw = await AsyncStorage.getItem(storageKey(pointer.userId, pointer.version));
    if (!raw) return null;
    const data = joinPersisted(pointer.session, JSON.parse(raw));
    return { data: { ...data, version: pointer.version }, etag: pointer.etag, version: pointer.version };
  } catch {
    return null;
  }
}

/** Removes every persisted bootstrap entry (logout, account switch, unauthorized). */
export async function clearBootstrapCache(): Promise<void> {
  try {
    const pointer = await readPointer();
    if (pointer) await AsyncStorage.removeItem(storageKey(pointer.userId, pointer.version)).catch(() => {});
    const keys = await AsyncStorage.getAllKeys();
    const stale = keys.filter((k) => k.startsWith(KEY_PREFIX));
    if (stale.length) await AsyncStorage.multiRemove(stale).catch(() => {});
  } catch {}
  await Keychain.resetGenericPassword({ service: SERVICE }).catch(() => {});
}
