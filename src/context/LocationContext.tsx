import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Platform, PermissionsAndroid } from 'react-native';
import Geolocation from 'react-native-geolocation-service';
import { GpsCoordinates } from '../types';
import { CONFIG } from '../constants/config';
import { isUsableScanFix } from '../utils/scanGpsFix';

interface LocationContextType {
  location: GpsCoordinates | null;
  permissionStatus: 'granted' | 'denied' | 'prompt' | null;
  isAcquiring: boolean;
  error: string | null;
  requestPermission: () => Promise<boolean>;
  getCurrentPosition: () => Promise<GpsCoordinates | null>;
  getLocationSnapshot: () => GpsCoordinates | null;
  /**
   * Instant scan position: the cached live fix when it is real, accurate (≤ 200 m) and recent
   * (≤ SCAN_FIX_MAX_AGE_MS by the fix's own timestamp); otherwise a fresh GPS lock; null if none.
   */
  getScanFix: () => Promise<GpsCoordinates | null>;
  /**
   * Call when a scanner opens: switches the live GPS watch to continuous high-frequency updates
   * so every can is stamped from the cache without a new GPS lock. Returns the stop function.
   */
  startScanSession: () => () => void;
}

// Scan-fix rules live in a pure module so they are unit-tested (tests/scanner_session.test.ts).
export { SCAN_FIX_MAX_AGE_MS, SCAN_FIX_MAX_ACCURACY_M, isUsableScanFix } from '../utils/scanGpsFix';

const LocationContext = createContext<LocationContextType>({} as LocationContextType);

export const LocationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [location, setLocation] = useState<GpsCoordinates | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<'granted' | 'denied' | 'prompt' | null>(null);
  const [isAcquiring, setIsAcquiring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Authenticated real-time GPS memory reference (null until genuine fix is acquired)
  const lastKnownLocationRef = useRef<GpsCoordinates | null>(null);

  const getLocationSnapshot = useCallback((): GpsCoordinates | null => {
    return lastKnownLocationRef.current;
  }, []);

  // Number of open scanners; while > 0 the live watch runs in high-frequency scan mode.
  const scanSessionCountRef = useRef(0);
  const [scanSessionActive, setScanSessionActive] = useState(false);
  const startScanSession = useCallback(() => {
    scanSessionCountRef.current += 1;
    setScanSessionActive(true);
    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      scanSessionCountRef.current = Math.max(0, scanSessionCountRef.current - 1);
      if (scanSessionCountRef.current === 0) setScanSessionActive(false);
    };
  }, []);

  const getCurrentPosition = useCallback(async (): Promise<GpsCoordinates | null> => {
    // If we have fresh genuine cached location within last 60 seconds, return immediately
    const now = Date.now();
    if (location && now - (location.timestamp || 0) < 60000) {
      return location;
    }
    if (lastKnownLocationRef.current && now - (lastKnownLocationRef.current.timestamp || 0) < 60000) {
      return lastKnownLocationRef.current;
    }

    setIsAcquiring(true);

    // Fast path: accept a recent network/cached fix (<= 2 min old) in well under a second
    const quick = await new Promise<GpsCoordinates | null>((resolve) => {
      Geolocation.getCurrentPosition(
        (position) => {
          const acc = typeof position.coords.accuracy === 'number' ? position.coords.accuracy : 999;
          if (acc > 200) return resolve(null);
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: acc,
            timestamp: position.timestamp || Date.now(),
          });
        },
        () => resolve(null),
        { enableHighAccuracy: false, timeout: 2500, maximumAge: 120000 }
      );
    });
    if (quick) {
      lastKnownLocationRef.current = quick;
      setLocation(quick);
      setError(null);
      setIsAcquiring(false);
      return quick;
    }

    return new Promise((resolve) => {
      Geolocation.getCurrentPosition(
        (position) => {
          const accuracy = typeof position.coords.accuracy === 'number' ? position.coords.accuracy : 999;
          if (accuracy > 200) {
            setIsAcquiring(false);
            setError(`GPS accuracy is insufficient (±${Math.round(accuracy)}m). High-accuracy satellite lock required.`);
            resolve(null);
            return;
          }

          const coords: GpsCoordinates = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy,
            timestamp: position.timestamp || Date.now(),
          };
          lastKnownLocationRef.current = coords;
          setLocation(coords);
          setError(null);
          setIsAcquiring(false);
          resolve(coords);
        },
        (err) => {
          setIsAcquiring(false);
          setError(`GPS Unavailable (${err.message || 'Timeout'}). Please ensure location services are enabled.`);
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
      );
    });
  }, [location]);

  const getCurrentPositionRef = useRef(getCurrentPosition);
  const pendingScanFixRef = useRef<Promise<GpsCoordinates | null> | null>(null);
  getCurrentPositionRef.current = getCurrentPosition;
  const getScanFix = useCallback(async (): Promise<GpsCoordinates | null> => {
    // Fast path: the live watch keeps this fresh while the scanner is open — no new GPS lock per can.
    const cached = lastKnownLocationRef.current;
    if (isUsableScanFix(cached)) return cached;
    // No usable cached fix (not yet locked, too old or too coarse): take a real lock. Cans
    // scanned while that lock is being taken share it instead of each starting their own.
    if (!pendingScanFixRef.current) {
      pendingScanFixRef.current = getCurrentPositionRef
        .current()
        .then((fresh) => (isUsableScanFix(fresh) ? fresh : null))
        .finally(() => {
          pendingScanFixRef.current = null;
        });
    }
    return pendingScanFixRef.current;
  }, []);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    try {
      if (Platform.OS === 'ios') {
        const auth = await Geolocation.requestAuthorization('whenInUse');
        if (auth === 'granted') {
          setPermissionStatus('granted');
          setError(null);
          const pos = await getCurrentPosition();
          return Boolean(pos);
        } else {
          setPermissionStatus('denied');
          setLocation(null);
          lastKnownLocationRef.current = null;
          setError('Location permission is denied. Offfline requires GPS access to cryptographically verify scans.');
          return false;
        }
      } else {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'Offfline Location Verification',
            message: 'Offfline requires real GPS access to cryptographically verify water bottle distribution.',
            buttonPositive: 'Grant Access',
            buttonNegative: 'Cancel',
          }
        );

        if (granted === PermissionsAndroid.RESULTS.GRANTED) {
          setPermissionStatus('granted');
          setError(null);
          const pos = await getCurrentPosition();
          return Boolean(pos);
        } else {
          setPermissionStatus('denied');
          setLocation(null);
          lastKnownLocationRef.current = null;
          setError('Location permission is denied. Offfline requires GPS access to cryptographically verify scans.');
          return false;
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to request location permission.');
      return false;
    }
  }, [getCurrentPosition]);

  // Detect existing permission once on mount
  useEffect(() => {
    (async () => {
      try {
        if (Platform.OS === 'android') {
          const check = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
          setPermissionStatus(check ? 'granted' : 'prompt');
        } else {
          const auth = await Geolocation.requestAuthorization('whenInUse');
          setPermissionStatus(auth === 'granted' ? 'granted' : 'prompt');
        }
      } catch (e) {}
    })();
  }, []);

  // Start (or restart) the background GPS watch as soon as permission is granted,
  // so a fix is already cached by the time the first QR is scanned. While a scanner is open
  // (scanSessionActive) the same watch runs in continuous high-frequency mode so a stationary
  // operator still gets fresh fixes; otherwise it uses battery-friendly distance thresholding.
  useEffect(() => {
    if (permissionStatus !== 'granted') return;
    let watchId: number | null = null;
    (async () => {
      try {
        // Prime the cache immediately with a quick fix
        Geolocation.getCurrentPosition(
          (pos) => {
            const accuracy = typeof pos.coords.accuracy === 'number' ? pos.coords.accuracy : 999;
            if (accuracy > 200) return;
            const coords: GpsCoordinates = {
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracy,
              timestamp: pos.timestamp || Date.now(),
            };
            // A cached priming fix may be older than what the watch already delivered.
            const prev = lastKnownLocationRef.current;
            if (prev && prev.timestamp >= coords.timestamp) return;
            lastKnownLocationRef.current = coords;
            setLocation(coords);
          },
          () => {},
          { enableHighAccuracy: false, timeout: 4000, maximumAge: 120000 }
        );

        // Keep position warm in background with distance thresholding
        watchId = Geolocation.watchPosition(
          (pos) => {
            const accuracy = typeof pos.coords.accuracy === 'number' ? pos.coords.accuracy : 999;
            if (accuracy > 200) return;

            const coords: GpsCoordinates = {
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracy,
              timestamp: pos.timestamp || Date.now(),
            };
            const prev = lastKnownLocationRef.current;
            lastKnownLocationRef.current = coords;

            // Only trigger state re-renders if position changed significantly (> 0.0005 deg ~ 50m)
            const hasMoved =
              !prev ||
              Math.abs(prev.latitude - coords.latitude) > 0.0005 ||
              Math.abs(prev.longitude - coords.longitude) > 0.0005;

            if (hasMoved) {
              setLocation(coords);
            }
          },
          (err) => {
            // Permission revoked mid-session: drop the cached fix so no further scan can use it.
            if (err && err.code === 1) {
              lastKnownLocationRef.current = null;
              setLocation(null);
            }
          },
          scanSessionActive
            ? { distanceFilter: 0, interval: 2000, fastestInterval: 1000, enableHighAccuracy: true, showLocationDialog: true }
            : { distanceFilter: 30, interval: 30000, fastestInterval: 15000, enableHighAccuracy: true }
        );
      } catch (e) {}
    })();

    return () => {
      if (watchId !== null) {
        Geolocation.clearWatch(watchId);
      }
    };
  }, [permissionStatus, scanSessionActive]);

  const contextValue = React.useMemo(
    () => ({
      location,
      permissionStatus,
      isAcquiring,
      error,
      requestPermission,
      getCurrentPosition,
      getLocationSnapshot,
      getScanFix,
      startScanSession,
    }),
    [location, permissionStatus, isAcquiring, error, requestPermission, getCurrentPosition, getLocationSnapshot, getScanFix, startScanSession]
  );

  return (
    <LocationContext.Provider value={contextValue}>
      {children}
    </LocationContext.Provider>
  );
};

export const useLocation = () => useContext(LocationContext);
export default LocationContext;
