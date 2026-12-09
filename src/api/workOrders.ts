import api from './client';
import apiCache from './cache';

/** Print / bottling / delivery work orders addressed to the caller's role. */
export const workOrdersApi = {
  list: (forceRefresh = false) =>
    apiCache.fetchWithCache('work_orders', () => api.get('/work-orders'), { ttlMs: 15000, forceRefresh }),
};

export default workOrdersApi;
