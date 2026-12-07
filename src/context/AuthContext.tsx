import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { User, UserRole } from '../types';
import { SecureStorage } from '../utils/secureStorage';
import { authApi } from '../api/auth';
import { setUnauthorizedHandler } from '../api/client';
import apiCache from '../api/cache';
import { normalizeApiError } from '../utils/apiError';
import { clearPincodeCache } from '../api/pincode';
import { clearAuthenticatedRuntimeConfig, hydrateRuntimeConfig } from '../constants/config';
import { resetClockCache } from '../services/clockService';
import { startRealtimeSync, stopRealtimeSync } from '../services/realtimeClient';

interface AuthContextType {
  user: User | null;
  token: string | null;
  role: UserRole | null;
  permissions: string[];
  hasPermission: (permission: string) => boolean;
  loading: boolean;
  sessionError: string | null;
  retrySession: () => Promise<void>;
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

function clearAllSessionState() {
  stopRealtimeSync();
  apiCache.bumpSessionGeneration();
  clearPincodeCache();
  resetClockCache();
  clearAuthenticatedRuntimeConfig();
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const isAuthenticatingRef = useRef(false);

  const signOut = useCallback(async () => {
    try {
      await authApi.logout().catch(() => {});
    } catch (e) {}
    clearAllSessionState();
    await SecureStorage.clearSession();
    apiCache.clear();
    setUser(null);
    setToken(null);
    setRole(null);
    setSessionError(null);
  }, []);

  const restoreSession = useCallback(async () => {
    setSessionError(null);
    try {
      await SecureStorage.init();
      const savedToken = SecureStorage.getCachedToken() || (await SecureStorage.getToken());

      if (savedToken) {
        const res = await authApi.me();
        const fetchedUser = res.data?.user || res.data?.profile;
        if (fetchedUser) {
          const fetchedRole = normalizeRole(fetchedUser.role);
          await SecureStorage.setUser(fetchedUser);
          setToken(savedToken);
          setUser(fetchedUser);
          setRole(fetchedRole);
          hydrateRuntimeConfig({ authToken: savedToken }).catch(() => {});
          startRealtimeSync();
          return;
        }
      }
    } catch (err: any) {
      if ([401, 403].includes(err?.response?.status)) {
        clearAllSessionState();
        await SecureStorage.clearSession();
        setUser(null);
        setToken(null);
        setRole(null);
      } else {
        setSessionError(err?.response?.data?.message || 'Unable to reach Offfline servers. Check your connection and retry.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const retrySession = useCallback(async () => {
    setLoading(true);
    await restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearAllSessionState();
      setUser(null);
      setToken(null);
      setRole(null);
    });
    restoreSession();
    return () => {
      setUnauthorizedHandler(null);
      stopRealtimeSync();
    };
  }, [restoreSession]);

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

        clearAllSessionState();
        await SecureStorage.setToken(res.data.token);
        if (res.data.refreshToken || res.data.refresh_token) {
          await SecureStorage.setRefreshToken(res.data.refreshToken || res.data.refresh_token);
        }
        await SecureStorage.setUser(u);

        setToken(res.data.token);
        setUser(u);
        setRole(normalized);
        hydrateRuntimeConfig({ authToken: res.data.token }).catch(() => {});
        startRealtimeSync();
        return { success: true };
      }
      return { success: false, message: res.data?.message || 'Login failed' };
    } catch (err: any) {
      return { success: false, message: normalizeApiError(err).message };
    } finally {
      isAuthenticatingRef.current = false;
    }
  }, []);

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

  const permissions = useMemo(() => {
    if (user && Array.isArray(user.permissions)) return user.permissions;
    if (user?.capabilities && typeof user.capabilities === 'object') {
      return Object.entries(user.capabilities)
        .filter(([, allowed]) => Boolean(allowed))
        .map(([key]) => key);
    }
    return [];
  }, [user]);

  const hasPermission = useCallback(
    (permission: string) => {
      if (user?.capabilities && permission in user.capabilities) {
        return Boolean(user.capabilities[permission]);
      }
      if (user && Array.isArray(user.permissions)) {
        return user.permissions.includes(permission);
      }
      return true;
    },
    [user]
  );

  const contextValue = useMemo(
    () => ({
      user,
      token,
      role,
      permissions,
      hasPermission,
      loading,
      sessionError,
      retrySession,
      signIn,
      signOut,
      updateProfile,
      refreshProfile,
    }),
    [user, token, role, permissions, hasPermission, loading, sessionError, retrySession, signIn, signOut, updateProfile, refreshProfile]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
export default AuthContext;
