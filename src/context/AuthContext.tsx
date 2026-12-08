import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, useSyncExternalStore } from 'react';
import { User } from '../types';
import { SecureStorage } from '../utils/secureStorage';
import { authApi } from '../api/auth';
import { setUnauthorizedHandler } from '../api/client';
import apiCache from '../api/cache';
import { normalizeApiError } from '../utils/apiError';
import { clearPincodeCache } from '../api/pincode';
import { purgeBootstrap, getBootstrapState, subscribeBootstrap, adoptBootstrapSession, hydrateBootstrapFromCache, loadBootstrap } from '../store/bootstrapStore';
import { createAccess } from '../utils/access';
import { isSectionError } from '../types/bootstrap';
import { clearAuthenticatedRuntimeConfig } from '../constants/config';
import { resetClockCache } from '../services/clockService';
import { startRealtimeSync, stopRealtimeSync } from '../services/realtimeClient';

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  sessionError: string | null;
  retrySession: () => Promise<void>;
  signIn: (phoneOrEmail: string, password: string, selectedRole?: string) => Promise<{ success: boolean; message?: string }>;
  signOut: () => Promise<void>;
  updateProfile: (data: any) => Promise<boolean>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

const MOBILE_ONLY_MESSAGE = 'This mobile app is exclusively for Water Plant and Distributor operations. Please use the Web portal for other accounts.';

/** The mobile app serves a session only when the backend's bootstrap gives it an operator surface. */
function isMobileSession(): boolean {
  return createAccess(getBootstrapState().data).surface !== null;
}

function clearAllSessionState(): Promise<void> {
  stopRealtimeSync();
  apiCache.bumpSessionGeneration();
  clearPincodeCache();
  resetClockCache();
  clearAuthenticatedRuntimeConfig();
  return purgeBootstrap();
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const isAuthenticatingRef = useRef(false);

  const signOut = useCallback(async () => {
    try {
      await authApi.logout().catch(() => {});
    } catch (e) {}
    await clearAllSessionState();
    await SecureStorage.clearSession();
    apiCache.clear();
    setUser(null);
    setToken(null);
    setSessionError(null);
  }, []);

  const restoreSession = useCallback(async () => {
    setSessionError(null);
    try {
      await SecureStorage.init();
      const savedToken = SecureStorage.getCachedToken() || (await SecureStorage.getToken());

      if (savedToken) {
        // Cold start: render from the persisted bootstrap, then revalidate (BootstrapProvider sends If-None-Match).
        const cachedUser = await hydrateBootstrapFromCache();
        if (cachedUser && isMobileSession()) {
          await SecureStorage.setUser(cachedUser);
          setToken(savedToken);
          setUser(cachedUser as User);
          startRealtimeSync();
          return;
        }
        if (cachedUser) await clearAllSessionState();

        // No usable cache: one request restores the session and brings the first-screen data; `/me` is the fallback.
        const bootUser = await adoptBootstrapSession().catch((e: any) => {
          if (e?.response?.status && e.response.status < 500) throw e;
          return null;
        });
        const res = bootUser ? { data: { user: bootUser } } : await authApi.me();
        const fetchedUser = (res.data as any)?.user || (res.data as any)?.profile;
        if (fetchedUser) {
          if (bootUser && !isMobileSession()) {
            await clearAllSessionState();
            await SecureStorage.clearSession();
            setUser(null);
            setToken(null);
            return;
          }
          await SecureStorage.setUser(fetchedUser);
          setToken(savedToken);
          setUser(fetchedUser);
          startRealtimeSync();
          return;
        }
      }
    } catch (err: any) {
      if ([401, 403].includes(err?.response?.status)) {
        await clearAllSessionState();
        await SecureStorage.clearSession();
        setUser(null);
        setToken(null);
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
        await clearAllSessionState();
        await SecureStorage.setToken(res.data.token);
        if (res.data.refreshToken || res.data.refresh_token) {
          await SecureStorage.setRefreshToken(res.data.refreshToken || res.data.refresh_token);
        }

        // The bootstrap decides whether this account belongs in the mobile app and carries its session.
        let sessionUser: any = null;
        try {
          sessionUser = await adoptBootstrapSession();
        } catch (e) {
          await clearAllSessionState();
          await SecureStorage.clearSession();
          return { success: false, message: normalizeApiError(e).message };
        }
        if (!isMobileSession()) {
          await clearAllSessionState();
          await SecureStorage.clearSession();
          return { success: false, message: MOBILE_ONLY_MESSAGE };
        }
        const u = sessionUser || res.data.user;
        await SecureStorage.setUser(u);

        setToken(res.data.token);
        setUser(u);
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

  // The session user is part of the bootstrap; a profile refresh is one conditional bootstrap revalidation.
  const refreshProfile = useCallback(async () => {
    try {
      await loadBootstrap({ force: true });
    } catch (e) {}
  }, []);

  // Keep `user` in step with bootstrap.session whenever a revalidation delivers a new one.
  const bootstrapSession = useSyncExternalStore(subscribeBootstrap, () => getBootstrapState().data?.session, () => undefined);
  useEffect(() => {
    if (!token || !bootstrapSession || isSectionError(bootstrapSession)) return;
    setUser((prev) => (prev === (bootstrapSession as unknown as User) ? prev : (bootstrapSession as unknown as User)));
    SecureStorage.setUser(bootstrapSession).catch(() => {});
  }, [token, bootstrapSession]);

  const contextValue = useMemo(
    () => ({
      user,
      token,
      loading,
      sessionError,
      retrySession,
      signIn,
      signOut,
      updateProfile,
      refreshProfile,
    }),
    [user, token, loading, sessionError, retrySession, signIn, signOut, updateProfile, refreshProfile]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
export default AuthContext;
