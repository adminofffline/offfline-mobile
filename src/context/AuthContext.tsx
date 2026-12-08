import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, useSyncExternalStore } from 'react';
import { User, UserRole } from '../types';
import { SecureStorage } from '../utils/secureStorage';
import { authApi } from '../api/auth';
import { setUnauthorizedHandler } from '../api/client';
import apiCache from '../api/cache';
import { normalizeApiError } from '../utils/apiError';
import { clearPincodeCache } from '../api/pincode';
import { clearBootstrap, getBootstrapState, subscribeBootstrap, adoptBootstrapSession } from '../store/bootstrapStore';
import { clearAuthenticatedRuntimeConfig } from '../constants/config';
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

export function isSupportedMobileRole(role: unknown): role is 'WATER_PLANT' | 'DISTRIBUTOR' {
  return role === 'WATER_PLANT' || role === 'DISTRIBUTOR';
}

function clearAllSessionState() {
  stopRealtimeSync();
  clearBootstrap();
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
        // One request restores the session and brings the first-screen data (bootstrap); `/me` is the fallback.
        const bootUser = await adoptBootstrapSession().catch((e: any) => {
          if (e?.response?.status && e.response.status < 500) throw e;
          return null;
        });
        const res = bootUser ? { data: { user: bootUser } } : await authApi.me();
        const fetchedUser = (res.data as any)?.user || (res.data as any)?.profile;
        if (fetchedUser) {
          if (!isSupportedMobileRole(fetchedUser.role)) {
            clearAllSessionState();
            await SecureStorage.clearSession();
            setUser(null);
            setToken(null);
            setRole(null);
            return;
          }
          const fetchedRole: UserRole = fetchedUser.role;
          await SecureStorage.setUser(fetchedUser);
          setToken(savedToken);
          setUser(fetchedUser);
          setRole(fetchedRole);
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

        if (!isSupportedMobileRole(u.role)) {
          return {
            success: false,
            message: 'This mobile app is exclusively for Water Plant and Distributor operations. Please use the Web portal for other accounts.',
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
        setRole(u.role);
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

  // Permissions are owned by the backend (bootstrap.permissions); nothing is derived or defaulted here.
  const bootstrapPermissions = useSyncExternalStore(subscribeBootstrap, () => getBootstrapState().data?.permissions, () => undefined);
  const permissions = useMemo(
    () => (Array.isArray(bootstrapPermissions) ? bootstrapPermissions : []),
    [bootstrapPermissions]
  );

  const hasPermission = useCallback((permission: string) => permissions.includes(permission), [permissions]);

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
