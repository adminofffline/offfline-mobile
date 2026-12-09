import api from './client';
import apiCache from './cache';

/** Campaigns visible to the caller (for a water plant: the campaigns allocated to it). */
export const campaignsApi = {
  list: (forceRefresh = false) =>
    apiCache.fetchWithCache('campaigns', () => api.get('/campaigns'), { ttlMs: 30000, forceRefresh }),
};

export default campaignsApi;
