import api from './client';
import { getBootstrapState } from '../store/bootstrapStore';
import { isSectionError } from '../types/bootstrap';

const cache = new Map<string, string | null>();

/** Pincode master already delivered by the bootstrap (options.pincodes), if present. */
function bootstrapPincodes(): any[] | null {
  const options = getBootstrapState().data?.options;
  if (!options || isSectionError(options)) return null;
  const list = (options as any).pincodes;
  return Array.isArray(list) && list.length > 0 ? list : null;
}

function toLocalityOptions(rows: any[]): LocalityOption[] {
  const seen = new Set<string>();
  return rows
    .filter((r) => r?.locality && /^\d{6}$/.test(String(r?.pincode)))
    .map((r) => ({ locality: String(r.locality).trim(), pincode: String(r.pincode) }))
    .filter((r) => {
      const key = `${r.locality.toLowerCase()}|${r.pincode}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/**
 * Resolves a 6-digit pincode to its locality name using the backend pincode master.
 * Returns null when the pincode is unknown or the backend is unreachable.
 */
export async function lookupLocality(pincode: string): Promise<string | null> {
  const pin = String(pincode || '').trim();
  if (!/^\d{6}$/.test(pin)) return null;
  if (cache.has(pin)) return cache.get(pin)!;

  const known = bootstrapPincodes();
  if (known) {
    const hit = known.find((r) => String(r?.pincode) === pin);
    if (hit?.locality) {
      cache.set(pin, String(hit.locality));
      return String(hit.locality);
    }
  }

  try {
    const res = await api.get('/pincodes', { params: { pincode: pin }, timeout: 6000 });
    const locality = res.data?.pincodes?.[0]?.locality || null;
    cache.set(pin, locality);
    return locality;
  } catch (e: any) {
    if (e?.response?.status === 404) {
      cache.set(pin, null);
    }
    return null;
  }
}

export interface LocalityOption {
  locality: string;
  pincode: string;
}

let allLocalities: LocalityOption[] | null = null;
let allLocalitiesPromise: Promise<LocalityOption[]> | null = null;

export function clearPincodeCache(): void {
  cache.clear();
  allLocalities = null;
  allLocalitiesPromise = null;
}

/** Loads active areas/localities from the backend pincode API and caches successful results. */
export function fetchAllLocalities(): Promise<LocalityOption[]> {
  if (allLocalities) return Promise.resolve(allLocalities);
  const known = bootstrapPincodes();
  if (known) {
    allLocalities = toLocalityOptions(known);
    return Promise.resolve(allLocalities);
  }
  if (!allLocalitiesPromise) {
    allLocalitiesPromise = api
      .get('/pincodes', { params: { limit: 1000 }, timeout: 8000 })
      .then((res) => {
        const rows: any[] = Array.isArray(res.data?.pincodes) ? res.data.pincodes : [];
        const list = toLocalityOptions(rows);
        allLocalities = list;
        return allLocalities;
      })
      .catch((err) => {
        allLocalitiesPromise = null; // allow retry on next attempt
        throw err;
      });
  }
  return allLocalitiesPromise;
}

/** Areas whose name (or pincode) matches the typed text; names starting with it come first. */
export function filterLocalities(list: LocalityOption[], query: string, max = 6): LocalityOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const starts: LocalityOption[] = [];
  const contains: LocalityOption[] = [];
  for (const o of list) {
    const name = o.locality.toLowerCase();
    if (name.startsWith(q) || o.pincode.startsWith(q)) starts.push(o);
    else if (name.includes(q)) contains.push(o);
  }
  const byName = (a: LocalityOption, b: LocalityOption) => a.locality.localeCompare(b.locality);
  return [...starts.sort(byName), ...contains.sort(byName)].slice(0, max);
}
