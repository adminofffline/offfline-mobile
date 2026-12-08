import api from './client';
import apiCache from './cache';

export type ScanStage = 'BOTTLING' | 'DISTRIBUTION';

const SCAN_CACHE = /^scans|^work_orders|^scan_stats|^settlements/;

/** One scans resource for every role; the server derives the stage from the caller's role. */
export const scansApi = {
  list: (
    params?: { limit?: number; today_only?: boolean; campaign_id?: string; party_id?: string },
    forceRefresh = false
  ) =>
    apiCache.fetchWithCache(
      `scans_${JSON.stringify(params || {})}`,
      () => api.get('/scans', { params }),
      { ttlMs: 15000, forceRefresh }
    ),

  create: async (data: {
    qr_id: string;
    qr_url?: string;
    campaign_id?: string;
    party_id?: string;
    location_name?: string;
    batch_id?: string;
    latitude?: number;
    longitude?: number;
    accuracy?: number;
  }) => {
    const res = await api.post('/scans', data);
    apiCache.invalidate(SCAN_CACHE);
    return res;
  },

  complete: async (data: { campaign_id: string; party_id?: string; location_name?: string }) => {
    const res = await api.post('/scans/complete', data);
    apiCache.invalidate(SCAN_CACHE);
    return res;
  },

  stats: (params?: { campaign_id?: string; party_id?: string }, forceRefresh = false) =>
    apiCache.fetchWithCache(
      `scan_stats_${params?.campaign_id || ''}_${params?.party_id || ''}`,
      () => api.get('/scans/stats', { params }),
      { ttlMs: 15000, forceRefresh }
    ),
};

export default scansApi;
