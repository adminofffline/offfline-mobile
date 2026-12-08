import api from './client';
import apiCache from './cache';

export const notificationsApi = {
  getNotifications: (params?: { page?: number; limit?: number; unread_only?: boolean }, forceRefresh = false) =>
    apiCache.fetchWithCache(
      `notifications_${JSON.stringify(params || {})}`,
      () => api.get('/notifications', { params }),
      { ttlMs: 15000, forceRefresh }
    ),

  // The unread counter is delivered by /bootstrap (counters.notifications_unread) and patched locally on read.

  markAsRead: async (id: string) => {
    const res = await api.post(`/notifications/${id}/read`);
    apiCache.invalidate(/notifications/);
    return res;
  },

  markAllAsRead: async () => {
    const res = await api.post('/notifications/read-all');
    apiCache.invalidate(/notifications/);
    return res;
  },
};

export default notificationsApi;
