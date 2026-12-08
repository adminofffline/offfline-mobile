import api from './client';
import apiCache from './cache';

/** Water-plant-only configuration and production log. */
export const waterPlantApi = {
  getOutput: (forceRefresh = false) =>
    apiCache.fetchWithCache('daily_output', () => api.get('/daily-output'), { ttlMs: 30000, forceRefresh }),

  saveOutput: async (data: {
    date: string;
    cans_filled: number;
    stickers_applied: number;
    batch_notes?: string | null;
  }) => {
    const res = await api.post('/daily-output', data);
    apiCache.invalidate(/^daily_output/);
    return res;
  },

  saveCapacity: async (data: {
    min_capacity: number;
    max_capacity: number;
    has_inhouse_printer: boolean;
    city?: string;
  }) => {
    const res = await api.put('/capacity', data);
    apiCache.invalidate(/^profile_/);
    return res;
  },
};

export default waterPlantApi;
