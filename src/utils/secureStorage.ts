import * as Keychain from 'react-native-keychain';
import AsyncStorage from '@react-native-async-storage/async-storage';

const TOKEN_SERVICE = 'in.offfline.app.auth';
const REFRESH_TOKEN_SERVICE = 'in.offfline.app.refresh';
const LEGACY_KEYS = [
  'offfline_user_data',
  'offfline_user_role',
  'offfline_auth_token_fallback',
  'offfline_refresh_token_fallback',
  'offfline_runtime_config',
];

// High-speed in-memory cache for active session credentials & transient profile state.
let _inMemoryToken: string | null = null;
let _inMemoryRefreshToken: string | null = null;
let _inMemoryUser: any | null = null;
let _inMemoryRole: string | null = null;
let _isInitialized = false;

export const SecureStorage = {
  // Synchronous 0.00ms token lookup for Axios interceptors
  getCachedToken(): string | null {
    return _inMemoryToken;
  },

  getCachedUser(): any | null {
    return _inMemoryUser;
  },

  getCachedRole(): string | null {
    return _inMemoryRole;
  },

  async init(): Promise<void> {
    if (_isInitialized) return;
    try {
      // Remove any legacy persisted business/user data from unencrypted AsyncStorage.
      await AsyncStorage.multiRemove(LEGACY_KEYS).catch(() => {});
      const [token, refreshToken] = await Promise.all([
        this.getToken(),
        this.getRefreshToken(),
      ]);
      _inMemoryToken = token;
      _inMemoryRefreshToken = refreshToken;
      _isInitialized = true;
    } catch {
      _isInitialized = true;
    }
  },

  async setToken(token: string): Promise<void> {
    _inMemoryToken = token;
    await Keychain.setGenericPassword('auth_token', token, { service: TOKEN_SERVICE });
  },

  async getToken(): Promise<string | null> {
    if (_inMemoryToken) return _inMemoryToken;
    try {
      const credentials = await Keychain.getGenericPassword({ service: TOKEN_SERVICE });
      if (credentials && credentials.password) {
        _inMemoryToken = credentials.password;
        return credentials.password;
      }
      return null;
    } catch {
      return null;
    }
  },

  async setRefreshToken(refreshToken: string): Promise<void> {
    _inMemoryRefreshToken = refreshToken;
    await Keychain.setGenericPassword('refresh_token', refreshToken, { service: REFRESH_TOKEN_SERVICE });
  },

  async getRefreshToken(): Promise<string | null> {
    if (_inMemoryRefreshToken) return _inMemoryRefreshToken;
    try {
      const credentials = await Keychain.getGenericPassword({ service: REFRESH_TOKEN_SERVICE });
      if (credentials && credentials.password) {
        _inMemoryRefreshToken = credentials.password;
        return credentials.password;
      }
      return null;
    } catch {
      return null;
    }
  },

  async setUser(user: any): Promise<void> {
    _inMemoryUser = user;
    if (user?.role) _inMemoryRole = user.role;
  },

  async getUser(): Promise<any | null> {
    return _inMemoryUser;
  },

  async clearSession(): Promise<void> {
    _inMemoryToken = null;
    _inMemoryRefreshToken = null;
    _inMemoryUser = null;
    _inMemoryRole = null;
    try {
      await Keychain.resetGenericPassword({ service: TOKEN_SERVICE }).catch(() => {});
      await Keychain.resetGenericPassword({ service: REFRESH_TOKEN_SERVICE }).catch(() => {});
      await AsyncStorage.multiRemove(LEGACY_KEYS).catch(() => {});
    } catch {}
  },
};

export default SecureStorage;
