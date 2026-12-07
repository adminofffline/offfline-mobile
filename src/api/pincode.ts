import api from './client';

const cache = new Map<string, string | null>();

/**
 * Resolves a 6-digit pincode to its locality name using the authoritative backend pincode master.
 * Returns null when the pincode is unknown or unavailable.
 */
export async function lookupLocality(pincode: string): Promise<string | null> {
  const pin = String(pincode || '').trim();
  if (!/^\d{6}$/.test(pin)) return null;
  if (cache.has(pin)) return cache.get(pin)!;

  let locality: string | null = null;
  try {
    const res = await api.get(`/pincodes/${pin}`, { timeout: 6000 });
    locality = res.data?.pincode?.locality || null;
    cache.set(pin, locality);
  } catch (e: any) {
    if (e?.response?.status === 404) {
      cache.set(pin, null);
    }
    return null;
  }
  return locality;
}

export interface LocalityOption {
  locality: string;
  pincode: string;
}

let allLocalities: LocalityOption[] | null = null;
let allLocalitiesPromise: Promise<LocalityOption[]> | null = null;

/** Loads active areas/localities from the authoritative backend /pincodes endpoint. */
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
        if (list.length > 0) {
          allLocalities = list;
        }
        return list;
      })
      .catch(() => {
        allLocalitiesPromise = null; // allow retry on next focus/query
        return [];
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
