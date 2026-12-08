import api from './client';
import apiCache from './cache';

/** The caller's business profile (water plant, press, distributor, brand). Admin may pass party_id. */
export const profileApi = {
  get: (party_id?: string, forceRefresh = false) =>
    apiCache.fetchWithCache(
      `profile_${party_id || 'me'}`,
      () => api.get('/profile', { params: { party_id } }),
      { ttlMs: 60000, forceRefresh }
    ),

  update: async (data: Record<string, unknown>) => {
    const res = await api.put('/profile', data);
    apiCache.invalidate(/^profile_/);
    return res;
  },
};

export default profileApi;
