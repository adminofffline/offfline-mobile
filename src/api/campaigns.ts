import api from './client';
import apiCache from './cache';

/** Campaigns visible to the caller (a brand's own, a plant's allocated batches, everything for admin). */
export const campaignsApi = {
  list: (forceRefresh = false) =>
    apiCache.fetchWithCache('campaigns', () => api.get('/campaigns'), { ttlMs: 30000, forceRefresh }),
  get: (id: string) => api.get(`/campaigns/${id}`),
  quote: (data: Record<string, unknown>) => api.post('/campaigns/quote', data),
  create: async (data: Record<string, unknown>) => {
    const res = await api.post('/campaigns', data);
    apiCache.invalidate(/^campaigns/);
    return res;
  },
};

export default campaignsApi;
