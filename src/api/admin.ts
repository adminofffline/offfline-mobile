import api from './client';
import apiCache from './cache';

/**
 * Admin Query Engine client. Eight domains, one endpoint each. List calls take the query spec
 * (fields, whitelisted filters, sort, page, limit<=200) so a screen requests only what it renders.
 * First screen data comes from bootstrap.dashboard / GET /admin/overview; everything else is on demand.
 */
export type AdminQuery = {
  fields?: string;
  sort?: string;
  page?: number;
  limit?: number;
  [filter: string]: string | number | boolean | undefined;
};

const key = (domain: string, q?: object) => `admin_${domain}_${JSON.stringify(q || {})}`;
const cached = <T>(domain: string, q: AdminQuery | undefined, get: () => Promise<T>, ttlMs: number, forceRefresh: boolean) =>
  apiCache.fetchWithCache(key(domain, q), get, { ttlMs, forceRefresh });
const refresh = async <T>(domain: string, req: Promise<T>) => {
  const res = await req;
  apiCache.invalidate(new RegExp(`^admin_${domain}_`));
  return res;
};

export type AdminSection = 'users' | 'campaigns' | 'scans' | 'settlements' | 'transactions';
export type FinanceView = 'transactions' | 'settlements' | 'summary' | 'pending' | 'paid' | 'requests' | 'held-scans';
export type AuditView = 'logs' | 'scans' | 'dispatches';
export type OrgRole = 'BRAND' | 'WATER_PLANT' | 'PRINTING_PRESS' | 'DISTRIBUTOR';

export const adminOverviewApi = {
  get: (include?: AdminSection[], forceRefresh = false) =>
    cached('overview', { include: include?.join(',') }, () => api.get('/admin/overview', { params: include ? { include: include.join(',') } : undefined }), 15000, forceRefresh),
};

export const adminUsersApi = {
  list: (q?: AdminQuery, forceRefresh = false) =>
    cached('users', q, () => api.get('/admin/users', { params: q }), 30000, forceRefresh),
  isiReviews: (q?: AdminQuery, forceRefresh = false) =>
    cached('users', { ...q, review: 'isi' }, () => api.get('/admin/users', { params: { ...q, review: 'isi' } }), 15000, forceRefresh),
  create: (data: object) => refresh('users', api.post('/admin/users', data)),
  update: (id: string, data: object) => refresh('users', api.put(`/admin/users/${id}`, data)),
  remove: (id: string) => refresh('users', api.delete(`/admin/users/${id}`)),
  approve: (id: string) => refresh('users', api.post(`/admin/users/${id}/approve`)),
  reject: (id: string, reason?: string) => refresh('users', api.post(`/admin/users/${id}/reject`, { reason })),
  approveIsi: (id: string) => refresh('users', api.post(`/admin/users/${id}/isi/approve`)),
  rejectIsi: (id: string, reason?: string) => refresh('users', api.post(`/admin/users/${id}/isi/reject`, { reason })),
};

export const adminOrganizationsApi = {
  list: (role: OrgRole, q?: AdminQuery, forceRefresh = false) =>
    cached('organizations', { ...q, role }, () => api.get('/admin/organizations', { params: { ...q, role } }), 60000, forceRefresh),
};

export const adminCampaignsApi = {
  list: (q?: AdminQuery, forceRefresh = false) =>
    cached('campaigns', q, () => api.get('/admin/campaigns', { params: q }), 15000, forceRefresh),
  approvals: (q?: AdminQuery, forceRefresh = false) =>
    cached('campaigns', { ...q, view: 'approvals' }, () => api.get('/admin/campaigns', { params: { ...q, view: 'approvals' } }), 15000, forceRefresh),
  workOrders: (role: 'WATER_PLANT' | 'DISTRIBUTOR' | 'PRINTING_PRESS', partyId?: string, forceRefresh = false) =>
    cached('campaigns', { view: 'work-orders', role, partyId }, () => api.get('/admin/campaigns', { params: { view: 'work-orders', role, party_id: partyId } }), 15000, forceRefresh),
  get: (id: string) => api.get(`/admin/campaigns/${id}`),
  analytics: (id: string) => api.get(`/admin/campaigns/${id}/analytics`),
  tracking: (id: string) => api.get(`/admin/campaigns/${id}/tracking`),
  approve: (id: string) => refresh('campaigns', api.post(`/admin/campaigns/${id}/approve`)),
  reject: (id: string, reason?: string) => refresh('campaigns', api.post(`/admin/campaigns/${id}/reject`, { reason })),
  cancel: (id: string, reason?: string) => refresh('campaigns', api.post(`/admin/campaigns/${id}/cancel`, { reason })),
  reset: (id: string) => refresh('campaigns', api.post(`/admin/campaigns/${id}/reset`)),
  setStatus: (id: string, status: string) => refresh('campaigns', api.put(`/admin/campaigns/${id}/status`, { status })),
  assign: (id: string, party: { plant_id: string } | { press_id: string } | { distributor_id: string }) =>
    refresh('campaigns', api.put(`/admin/campaigns/${id}/assignments`, party)),
};

export const adminFinanceApi = {
  list: (view: FinanceView, q?: AdminQuery, forceRefresh = false) =>
    cached('finance', { ...q, view }, () => api.get('/admin/finance', { params: { ...q, view } }), 30000, forceRefresh),
  action: (action: 'payout' | 'process' | 'approve' | 'reject' | 'generate' | 'release-held', body: object = {}) =>
    refresh('finance', api.post(`/admin/finance/${action}`, body)),
  voucher: (settlementId: string) => api.get(`/admin/finance/settlements/${settlementId}/voucher`),
};

export const adminAuditApi = {
  list: (view: AuditView, q?: AdminQuery, forceRefresh = false) =>
    cached('audit', { ...q, view }, () => api.get('/admin/audit', { params: { ...q, view } }), 15000, forceRefresh),
};

export const adminSettingsApi = {
  get: (section: 'pricing' | 'settlement' | 'pincodes', q?: AdminQuery, forceRefresh = false) =>
    cached('settings', { ...q, section }, () => api.get('/admin/settings', { params: { ...q, section } }), 60000, forceRefresh),
  update: (section: 'pricing' | 'settlement', data: object) =>
    refresh('settings', api.put('/admin/settings', data, { params: { section } })),
};

export const adminReportsApi = {
  analytics: (forceRefresh = false) =>
    cached('reports', { type: 'analytics' }, () => api.get('/admin/reports', { params: { type: 'analytics' } }), 30000, forceRefresh),
  export: (type: 'transactions' | 'settlements') => api.post('/admin/reports', { type }),
};
