import api from './client';
import apiCache from './cache';

/** Print / bottling / delivery work orders addressed to the caller's role. */
export const workOrdersApi = {
  list: (forceRefresh = false) =>
    apiCache.fetchWithCache('work_orders', () => api.get('/work-orders'), { ttlMs: 15000, forceRefresh }),

  accept: async (id: string, info?: Record<string, unknown>) => {
    const res = await api.post(`/work-orders/${id}/accept`, info);
    apiCache.invalidate(/^work_orders/);
    return res;
  },

  reject: async (id: string, reason?: string) => {
    const res = await api.post(`/work-orders/${id}/reject`, { reason });
    apiCache.invalidate(/^work_orders/);
    return res;
  },

  updateStatus: async (id: string, status: string, title?: string) => {
    const res = await api.put(`/work-orders/${id}/status`, { status, title });
    apiCache.invalidate(/^work_orders/);
    return res;
  },
};

export default workOrdersApi;
