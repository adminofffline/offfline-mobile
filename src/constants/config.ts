import { Platform } from 'react-native';

const PRODUCTION_API_URL = 'https://api.offfline.in/api';
const PRODUCTION_BACKEND_ORIGIN = 'https://api.offfline.in';

export const CONFIG = {
  API_BASE_URL: PRODUCTION_API_URL,
  BACKEND_ORIGIN: PRODUCTION_BACKEND_ORIGIN,
  APP_NAME: 'Offfline',
  APP_VERSION: '1.0.0',
  PLATFORM: Platform.OS,
  SCAN_DEBOUNCE_MS: 1200,
  REQUEST_TIMEOUT_MS: 15000,
};

export default CONFIG;
