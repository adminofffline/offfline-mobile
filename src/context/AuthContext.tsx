import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { User, UserRole } from '../types';
import { SecureStorage } from '../utils/secureStorage';
import { authApi } from '../api/auth';
import { setUnauthorizedHandler } from '../api/client';
import apiCache from '../api/cache';
import { normalizeApiError } from '../utils/apiError';
import { refreshRuntimeConfig, clearRuntimeConfig } from '../services/appConfig';
import { syncAuthoritativeClock, resetClockClient } from '../services/clockService';
import { startRealtimeSync, stopRealtimeSync } from '../services/realtimeClient';

interface AuthContextType {
  user: User | null;
  token: string | null;
  role: UserRole | null;
  loading: boolean;
  signIn: (phoneOrEmail: string, password: string, selectedRole?: string) => Promise<{ success: boolean; message?: string }>;
  signOut: () => Promise<void>;
  updateProfile: (data: any) => Promise<boolean>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function normalizeRole(roleInput?: string): UserRole {
  if (!roleInput) return 'WATER_PLANT';
  const r = String(roleInput).toUpperCase().trim();
  if (r.includes('DISTRIBUTOR')) return 'DISTRIBUTOR';
  if (r.includes('PLANT') || r.includes('MFR') || r.includes('MANUFACTURER')) return 'WATER_PLANT';
  return 'WATER_PLANT';
}

export function isSupportedMobileRole(roleInput?: string): boolean {
  if (!roleInput) return false;
  const r = String(roleInput).toUpperCase().trim();
  return r.includes('DISTRIBUTOR') || r.includes('PLANT') || r.includes('MFR') || r.includes('MANUFACTURER');
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(true);
  const isAuthenticatingRef = useRef(false);

  const bootstrapBackendServices = useCallback(() => {
    refreshRuntimeConfig(true).catch(() => {});
    syncAuthoritativeClock().catch(() => {});
    startRealtimeSync();
  }, []);

  const signOut = useCallback(async () => {
    stopRealtimeSync();
    clearRuntimeConfig();
    resetClockClient();
    try {
      await authApi.logout().catch(() => {});
    } catch (e) {}
    await SecureStorage.clearSession();
    apiCache.clear();
    setUser(null);
    setToken(null);
    setRole(null);
  }, []);

  const restoreSession = useCallback(async () => {
    try {
      await SecureStorage.init();
      const savedToken = SecureStorage.getCachedToken() || (await SecureStorage.getToken());

      if (savedToken) {
        setToken(savedToken);
        const res = await authApi.me();
        const fetchedUser = res.data?.user || res.data?.profile;
        if (fetchedUser) {
          const fetchedRole = normalizeRole(fetchedUser.role);
          setUser(fetchedUser);
          setRole(fetchedRole);
          await SecureStorage.setUser(fetchedUser);
          bootstrapBackendServices();
        } else {
          await signOut();
        }
      }
    } catch (e: any) {
      if (e?.response?.status === 401) {
        await signOut();
      } else {
        console.warn('Failed to restore mobile auth session:', e);
      }
    } finally {
      setLoading(false);
    }
  }, [bootstrapBackendServices, signOut]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      signOut();
    });
    restoreSession();
  }, [restoreSession, signOut]);

  const signIn = useCallback(async (phoneOrEmail: string, password: string, selectedRole = 'WATER_PLANT') => {
    if (isAuthenticatingRef.current) {
      return { success: false, message: 'Authentication in progress...' };
    }
    isAuthenticatingRef.current = true;

    try {
      const payload: any = { password };
      if (phoneOrEmail.includes('@')) {
        payload.email = phoneOrEmail.trim(); // case-sensitive: sent exactly as typed
      } else {
        payload.phone = phoneOrEmail.trim();
      }
      payload.role = selectedRole;

      const res = await authApi.login(payload);
      if (res.data?.token && res.data?.user) {
        const u = res.data.user;
        const normalized = normalizeRole(u.role || selectedRole);

        if (!isSupportedMobileRole(u.role)) {
          return {
            success: false,
            message: 'This mobile app is exclusively for Water Plant and Distributor operations. Please use the Web portal for Admin/Brand accounts.',
          };
        }

        await SecureStorage.setToken(res.data.token);
        if (res.data.refreshToken || res.data.refresh_token) {
          await SecureStorage.setRefreshToken(res.data.refreshToken || res.data.refresh_token);
        }
        await SecureStorage.setUser(u);

        setToken(res.data.token);
        setUser(u);
        setRole(normalized);
        bootstrapBackendServices();
        return { success: true };
      }
      return { success: false, message: res.data?.message || 'Login failed' };
    } catch (err: any) {
      return { success: false, message: normalizeApiError(err).message };
    } finally {
      isAuthenticatingRef.current = false;
    }
  }, [bootstrapBackendServices]);


  const updateProfile = useCallback(async (data: any): Promise<boolean> => {
    try {
      const res = await authApi.updateProfile(data);
      if (res.data?.user || res.data?.profile) {
        const updated = res.data.user || res.data.profile;
        setUser(updated);
        await SecureStorage.setUser(updated);
        return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await authApi.me();
      if (res.data?.user || res.data?.profile) {
        const fetched = res.data.user || res.data.profile;
        setUser(fetched);
        await SecureStorage.setUser(fetched);
      }
    } catch (e) {}
  }, []);

  const contextValue = useMemo(
    () => ({
      user,
      token,
      role,
      loading,
      signIn,
      signOut,
      updateProfile,
      refreshProfile,
    }),
    [user, token, role, loading, signIn, signOut, updateProfile, refreshProfile]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
export default AuthContext;
