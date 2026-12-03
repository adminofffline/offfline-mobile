import api from './client';
import { CHENNAI_LOCALITY_PROFILES } from '../utils/locationProfiles';

const cache = new Map<string, string | null>();

/**
 * Resolves a 6-digit pincode to its locality name (e.g. 600091 -> "Madipakkam")
 * using the backend pincode master. Falls back to the bundled Chennai list when offline.
 * Returns null when the pincode is unknown.
 */
export async function lookupLocality(pincode: string): Promise<string | null> {
  const pin = String(pincode || '').trim();
  if (!/^\d{6}$/.test(pin)) return null;
  if (cache.has(pin)) return cache.get(pin)!;

  let locality: string | null = null;
  try {
    const res = await api.get(`/pincodes/${pin}`, { timeout: 6000 });
    locality = res.data?.pincode?.locality || null;
  } catch (e: any) {
    if (e?.response?.status !== 404) {
      // Network problem: use the bundled list but don't cache, so we retry next time
      return CHENNAI_LOCALITY_PROFILES[pin]?.name || null;
    }
  }
  if (!locality) locality = CHENNAI_LOCALITY_PROFILES[pin]?.name || null;
  cache.set(pin, locality);
  return locality;
}

export interface LocalityOption {
  locality: string;
  pincode: string;
}

let allLocalities: LocalityOption[] | null = null;
let allLocalitiesPromise: Promise<LocalityOption[]> | null = null;

const bundledLocalities = (): LocalityOption[] =>
  Object.values(CHENNAI_LOCALITY_PROFILES).map((p) => ({ locality: p.name, pincode: p.pincode }));

/** Loads every active area/locality from the backend once (≈160 rows) and caches it. */
export function fetchAllLocalities(): Promise<LocalityOption[]> {
  if (allLocalities) return Promise.resolve(allLocalities);
  if (!allLocalitiesPromise) {
    allLocalitiesPromise = api
      .get('/pincodes', { params: { limit: 1000 }, timeout: 8000 })
      .then((res) => {
        const rows: any[] = Array.isArray(res.data?.pincodes) ? res.data.pincodes : [];
        const seen = new Set<string>();
        const list = rows
          .filter((r) => r?.locality && /^\d{6}$/.test(String(r?.pincode)))
          .map((r) => ({ locality: String(r.locality).trim(), pincode: String(r.pincode) }))
          .filter((r) => {
            const key = `${r.locality.toLowerCase()}|${r.pincode}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
        allLocalities = list.length ? list : bundledLocalities();
        return allLocalities;
      })
      .catch(() => {
        allLocalitiesPromise = null; // retry next time
        return bundledLocalities();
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
