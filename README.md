# Offfline Mobile App (Pure React Native CLI)

A dedicated, high-performance **Bare React Native (Android + iOS)** mobile application for the **Water Plant** and **Distributor** operations of the Offfline platform.

## Key Features

- **Pure React Native CLI**: Zero Expo dependencies. Clean bare setup with native `android/` and `ios/` projects.
- **Single Production Backend**: Direct integration with `https://api.offfline.in/api/v1` using standard JWT tokens and refresh interceptors.
- **Unified Login**: Exact UI and brand identity as the web frontend with role switcher (`WATER_PLANT` & `DISTRIBUTOR`), phone/email login, and registration flows.
- **60 FPS VisionCamera QR Scanner**: Real-time barcode scanning powered by `react-native-vision-camera` (v4) with sound & haptic feedback (`react-native-haptic-feedback`), 1.2s duplicate prevention cache, and automatic GPS coordinate tagging.
- **Mandatory Location Enforcement**: High-accuracy GPS acquisition (`react-native-geolocation-service`) enforcing verifiable proof of bottling and retail delivery compliance.
- **Water Plant Dashboard**:
  - Bottling queue with live progress and sleeve specification inspector.
  - Settlement ledger with 24H EOD countdown timer (10:00 PM IST) and payment disbursement requests.
  - Batch inventory and daily output logs.
- **Distributor Terminal**:
  - Real-time verified delivery scans grouped by IP / locality.
  - CanQR audit record details with GPS coordinates and timestamps.
  - Settlement overview with 24H EOD countdown timer (06:00 PM IST) and payment disbursement requests.

---

## Quick Start

### 1. Install Dependencies
```bash
cd offfline-mobile
npm install --legacy-peer-deps
```

### 2. Configure Environment
Copy `.env.example` to `.env` (defaults to production backend):
```env
EXPO_PUBLIC_BACKEND_ORIGIN=https://api.offfline.in
EXPO_PUBLIC_API_BASE_URL=https://api.offfline.in/api/v1
```
`EXPO_PUBLIC_REQUEST_TIMEOUT_MS` (optional, default 8000) overrides the request timeout.
If neither variable is set, `src/constants/config.ts` falls back to the production origin `https://api.offfline.in` (API at `/api/v1`) so a build without a `.env` never ships an empty API URL. Set `EXPO_PUBLIC_BACKEND_ORIGIN` or `EXPO_PUBLIC_API_BASE_URL` to point at staging/local.
These are inlined at build time by `babel.config.js`; the backend can override them at runtime.

### 3. Run Development Server
```bash
# Start Metro Bundler
npm start

# Run on Android Emulator / Physical Device
npm run android

# Run on iOS Simulator (macOS required)
# (Ensure 'cd ios && pod install' is run first)
npm run ios
```

---

## Directory Structure

```
offfline-mobile/
├── App.tsx                      # Root component with Providers
├── index.js                     # React Native CLI entry point (AppRegistry)
├── metro.config.js              # Metro bundler configuration
├── babel.config.js              # React Native Babel preset
├── package.json                 # Dependencies & scripts
├── android/                     # Native Android project (Gradle, Manifest, Kotlin)
├── ios/                         # Native iOS project (Podfile, Info.plist, ObjC++)
└── src/
    ├── api/                     # Central Axios client & API methods
    │   ├── auth.ts            # /auth/*, /me
    │   ├── client.ts
    │   ├── profile.ts         # /profile
    │   ├── workOrders.ts      # /work-orders
    │   ├── scans.ts           # /scans
    │   ├── settlements.ts     # /settlements, /transactions
    │   ├── campaigns.ts       # /campaigns
    │   ├── waterPlant.ts      # /capacity, /daily-output
    │   ├── notifications.ts, pincode.ts
    ├── components/              # Shared UI components
    │   ├── CountdownTimer.tsx
    │   ├── Header.tsx
    │   ├── LocationEnforcer.tsx
    │   ├── MetricCard.tsx
    │   ├── StatusBadge.tsx
    │   ├── ToastBanner.tsx
    │   └── UserMenuModal.tsx
    ├── constants/               # Theme & config
    │   ├── config.ts
    │   └── theme.ts
    ├── context/                 # Auth & Location providers
    │   ├── AuthContext.tsx
    │   └── LocationContext.tsx
    ├── navigation/              # React Navigation stacks & tabs
    │   ├── AuthNavigator.tsx
    │   ├── DistributorNavigator.tsx
    │   ├── WaterPlantNavigator.tsx
    │   └── RootNavigator.tsx
    ├── screens/                 # Screens & Modals
    │   ├── auth/
    │   │   ├── DistributorRegisterScreen.tsx
    │   │   ├── ForgotPasswordScreen.tsx
    │   │   ├── WaterPlantRegisterScreen.tsx
    │   │   ├── StatusScreens.tsx
    │   │   └── UnifiedLoginScreen.tsx
    │   ├── distributor/
    │   │   ├── CanDetailModal.tsx
    │   │   ├── DistributorDashboardScreen.tsx
    │   │   └── DistributorProfileModal.tsx
    │   ├── water-plant/
    │   │   ├── WaterPlantBatchesScreen.tsx
    │   │   ├── WaterPlantDashboardScreen.tsx
    │   │   ├── WaterPlantOrderDetailModal.tsx
    │   │   ├── WaterPlantOutputScreen.tsx
    │   │   └── WaterPlantProfileModal.tsx
    │   └── shared/
    │       ├── NotificationsScreen.tsx
    │       └── QRScannerModal.tsx
    ├── types/                   # TypeScript interfaces
    │   └── index.ts
    └── utils/                   # Helpers
        ├── formatters.ts
        ├── qrCode.ts
        ├── secureStorage.ts
        └── soundService.ts
```

## Backend-driven model (current)

- API client lives in `src/api/` and targets the single `/api/v1` mount. Role comes from the session; there are no `x-*-id` headers.
- After login the app calls `GET /api/v1/bootstrap` once (ETag revalidation) via `BootstrapContext`. Permissions, `route_access`, navigation, status labels, options and counters all come from it. The bootstrap payload is cached with `src/utils/bootstrapCache.ts` (Keychain pointer + AsyncStorage payload keyed by user and version).
- Status text is rendered with `useLabels(group)` (`campaign_stage`, `campaign_status`, `settlement_status`, `work_order_status`, `scan_stage`, `transaction_status`). Do not add inline status maps.
- Surfaces are chosen from permissions in `src/utils/access.ts`: `plant`, `distributor`, or `admin`. The admin surface is a read-only landing screen (`AdminLandingScreen`); admin tools live in the web portal.
- Tests: `npm test`.
