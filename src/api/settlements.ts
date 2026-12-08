import api from './client';
import apiCache from './cache';

/** Settlements for the caller's role (admin uses adminFinanceApi). Filters are query params. */
export const settlementsApi = {
  list: (params?: { party_id?: string; role?: string; status?: string; date?: string }, forceRefresh = false) =>
    apiCache.fetchWithCache(
      `settlements_${JSON.stringify(params || {})}`,
      () => api.get('/settlements', { params }),
      { ttlMs: 30000, forceRefresh }
    ),

  get: (id: string, forceRefresh = false) =>
    apiCache.fetchWithCache(`settlements_detail_${id}`, () => api.get(`/settlements/${id}`), {
      ttlMs: 60000,
      forceRefresh,
    }),

  requestPayment: async (id: string) => {
    const res = await api.post(`/settlements/${id}/payment-request`);
    apiCache.invalidate(/^settlements/);
    return res;
  },
};

export default settlementsApi;
