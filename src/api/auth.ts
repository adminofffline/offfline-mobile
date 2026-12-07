import api from './client';
import { SecureStorage } from '../utils/secureStorage';

export const authApi = {
  login: (data: { phone?: string; email?: string; password: string; role?: string }) =>
    api.post('/auth/login', data),

  register: (data: {
    fullName?: string;
    ownerName?: string;
    companyName?: string;
    plantName?: string;
    organization?: string;
    phone: string;
    password: string;
    role: string;
    email?: string;
    address?: string;
    isi?: string;
    isiNumber?: string;
    isi_registration_number?: string;
    fssai?: string;
    dailyCapacity?: string;
    capacity?: string;
    upi_id?: string;
    pincode?: string;
    area?: string;
    city?: string;
    [key: string]: any;
  }) => api.post('/auth/register', data),

  me: () => api.get('/auth/me'),

  updateProfile: (data: any) => api.put('/auth/profile', data),

  changePassword: async (data: { current_password?: string; new_password?: string }) => {
    const response = await api.post('/auth/change-password', data);
    const cachedToken = SecureStorage.getCachedToken();
    const authHeader = response.config?.headers?.Authorization;
    if (cachedToken && authHeader === `Bearer ${cachedToken}`) {
      const nextToken = response.data?.token;
      const nextRefresh = response.data?.refresh_token || response.data?.refreshToken;
      const writes: Promise<void>[] = [];
      if (typeof nextToken === 'string' && nextToken) {
        writes.push(SecureStorage.setToken(nextToken));
      }
      if (typeof nextRefresh === 'string' && nextRefresh) {
        writes.push(SecureStorage.setRefreshToken(nextRefresh));
      }
      if (writes.length > 0) {
        await Promise.all(writes);
      }
    }
    return response;
  },

  refresh: (refresh_token: string) =>
    api.post('/auth/refresh-token', { refresh_token }),

  logout: async (all = false) =>
    api.post('/auth/logout', { all, refresh_token: await SecureStorage.getRefreshToken() }),

  sendOtp: (phone: string, role?: string, purpose = 'REGISTER') =>
    api.post('/auth/send-otp', { phone, role, purpose }),

  verifyOtp: (phone: string, code: string, purpose = 'REGISTER') =>
    api.post('/auth/verify-otp', { phone, code, purpose }),

  forgotPassword: (identifier: string) =>
    api.post('/auth/forgot-password', { identifier }),

  resetPassword: (data: { identifier: string; code: string; new_password: string }) =>
    api.post('/auth/reset-password', data),
};

export default authApi;
