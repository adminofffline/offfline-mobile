import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  SafeAreaView,
  StatusBar,
  Animated,
  Dimensions,
  Platform,
  Linking,
  TouchableOpacity,
} from 'react-native';
import {
  Camera as VisionCamera,
  useCameraDevice,
  useCameraFormat,
  useCameraPermission,
  useCodeScanner,
} from 'react-native-vision-camera';
import {
  X,
  SwitchCamera,
  Flashlight,
  FlashlightOff,
  Sparkles,
  QrCode,
  Zap,
  CheckCircle2,
  Check,
  Camera as CameraIcon,
  ShieldAlert,
  AlertTriangle,
  ArrowRight,
  MapPin,
  Navigation,
} from 'lucide-react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import { NativePressable } from './common/NativePressable';
import { useLocation } from '../context/LocationContext';
import { extractCleanQrId, toCanonicalQrUrl, isValidQrId } from '../utils/locationProfiles';
import { createScanFrameGate, MAX_CONCURRENT_SCANS } from '../utils/scanFrameGate';

const { width } = Dimensions.get('window');
const SCAN_FRAME_SIZE = Math.min(width - 64, 270);
// A code that just produced a popup is ignored until the camera has not seen it for this long.
const SUPPRESS_RELEASE_MS = 1500;

const formatCampaignTitle = (title?: string) => {
  if (!title) return '';
  const clean = String(title).trim();
  if (clean.startsWith('CMP_') || clean.startsWith('CAMP_') || clean.startsWith('REQ_')) {
    return clean.replace(/^(CMP_|CAMP_|REQ_)/, '').replace(/_/g, ' ');
  }
  return clean;
};

export interface DashboardQRScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onScan: (scannedCode: string) => Promise<{
    success?: boolean;
    message?: string;
    can_id?: string;
    campaign_id?: string;
    campaign_title?: string;
    brand_name?: string;
    plant_name?: string;
    distributor_name?: string;
    location_name?: string;
    rate_per_unit?: number;
    current_count?: number;
    allocated_quantity?: number;
    already_scanned?: boolean;
    is_rescan?: boolean;
    plant_scan_required?: boolean;
    code?: string;
    qr_url?: string;
    [key: string]: any;
  } | void> | void;
  onSimulateBulk?: (amount: number) => Promise<void> | void;
  onComplete?: (totalScannedInSession: number) => void;
  onPerformLiveScan?: () => void;
  title?: string;
  activeCampaignTitle?: string;
  activeCampaignBrand?: string;
  isPlant?: boolean;
}

export const DashboardQRScannerModal: React.FC<DashboardQRScannerModalProps> = ({
  visible,
  onClose,
  onScan,
  onSimulateBulk,
  onComplete,
  onPerformLiveScan,
  title = 'Live Scanner',
  activeCampaignTitle = 'All-Batch Can Verification',
  activeCampaignBrand,
  isPlant = true,
}) => {
  if (!visible) return null;

  return (
    <ActiveScannerContent
      onClose={onClose}
      onScan={onScan}
      onSimulateBulk={onSimulateBulk}
      onComplete={onComplete}
      onPerformLiveScan={onPerformLiveScan}
      title={title}
      activeCampaignTitle={activeCampaignTitle}
      activeCampaignBrand={activeCampaignBrand}
      isPlant={isPlant}
    />
  );
};

const ActiveScannerContent: React.FC<Omit<DashboardQRScannerModalProps, 'visible'>> = ({
  onClose,
  onScan,
  onSimulateBulk,
  onComplete,
  onPerformLiveScan,
  title = 'Live Scanner',
  activeCampaignTitle = 'All-Batch Can Verification',
  activeCampaignBrand,
  isPlant,
}) => {
  const { hasPermission, requestPermission } = useCameraPermission();
  const [isSimMode, setIsSimMode] = useState(false);
  const [cameraPosition, setCameraPosition] = useState<'back' | 'front'>('back');
  const [torch, setTorch] = useState(false);
  const [sessionCount, setSessionCount] = useState(0);
  // "Complete Scanning" confirmation popup, and whether a scan request is still running
  // (the batch is only finalized once the last in-flight can has a result).
  const [showCompleteConfirm, setShowCompleteConfirm] = useState(false);
  const [scanInFlight, setScanInFlight] = useState(false);
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);
  const [hudFeedback, setHudFeedback] = useState<{
    status: 'IDLE' | 'SUCCESS' | 'DUPLICATE' | 'ERROR';
    message: string;
    canId?: string;
  }>({ status: 'IDLE', message: 'Ready to scan' });
  const [duplicateModalData, setDuplicateModalData] = useState<{
    canId: string;
    message: string;
  } | null>(null);

  const {
    requestPermission: requestLocationPermission,
    getCurrentPosition: refreshLocationPosition,
    startScanSession,
  } = useLocation();

  // Closing/unmount guard. Once the operator exits, the camera is deactivated, frames that are
  // still queued are ignored, and a late scan result no longer updates this (closed) screen.
  const isClosingRef = useRef(false);
  const isMountedRef = useRef(true);
  const [cameraActive, setCameraActive] = useState(true);

  useEffect(() => {
    isMountedRef.current = true;
    isClosingRef.current = false;
    // Keep a live GPS fix cached for the whole scanner session (no new lock per can).
    const stopScanSession = startScanSession ? startScanSession() : undefined;
    return () => {
      isMountedRef.current = false;
      isClosingRef.current = true;
      if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
      hudTimerRef.current = null;
      stopScanSession?.();
    };
  }, [startScanSession]);

  /** Stop frame processing first, then leave the scanner. */
  const beginClose = useCallback(() => {
    isClosingRef.current = true;
    setCameraActive(false);
    setTorch(false);
  }, []);
  const handleClose = useCallback(() => {
    beginClose();
    onClose();
  }, [beginClose, onClose]);
  const [gpsErrorModalData, setGpsErrorModalData] = useState<{
    code: string;
    canId: string;
    message: string;
  } | null>(null);
  const [isRetryingGps, setIsRetryingGps] = useState(false);
  const [wrongPlantModalData, setWrongPlantModalData] = useState<{ canId: string; message: string; title?: string } | null>(null);
  const processCodeRef = useRef<((rawVal: string, isManual?: boolean) => Promise<void>) | null>(null);

  const cameraDevice = useCameraDevice(cameraPosition);
  // QR detection runs on every video frame: a 720p stream is decoded far faster than the
  // device's default (often 4K) and a QR held in the viewfinder is still read reliably.
  const cameraFormat = useCameraFormat(cameraDevice, [
    { videoResolution: { width: 1280, height: 720 } },
    { fps: 30 },
  ]);
  // Frame de-duplication: per-code 2.5 s cooldown + in-flight lock (utils/scanFrameGate).
  const frameGateRef = useRef(createScanFrameGate());
  // Distinct cans verified in this scanner session (drives the live count).
  const sessionVerifiedRef = useRef<Set<string>>(new Set());
  const sessionScannedCodesRef = useRef<Set<string>>(new Set());
  const sessionScannedUrlsRef = useRef<Set<string>>(new Set());
  const verifiedCanIdsRef = useRef<Set<string>>(new Set());
  // Codes whose result was just shown (duplicate popup, wrong-plant rejection). They stay
  // ignored while the camera keeps seeing them, so the popup does not reopen on the next
  // frame after "Scan Next Bottle". Released once the code is out of view for a moment.
  const suppressedCodesRef = useRef<Map<string, number>>(new Map());
  const hudTimerRef = useRef<any>(null);

  const laserAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const badgeAnim = useRef(new Animated.Value(0)).current;

  // Flash transient HUD feedback
  const flashHud = useCallback((status: 'SUCCESS' | 'DUPLICATE' | 'ERROR', message: string, canId?: string) => {
    if (isClosingRef.current) return;
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    setHudFeedback({ status, message, canId });
    hudTimerRef.current = setTimeout(() => {
      setHudFeedback({ status: 'IDLE', message: 'Ready to scan' });
    }, status === 'SUCCESS' ? 1200 : 2500);
  }, []);

  // Show high-impact Duplicate Popup dialog
  const showDuplicatePopup = useCallback(
    (code: string, customMsg?: string) => {
      ReactNativeHapticFeedback.trigger('notificationWarning', { enableVibrateFallback: true });
      setLastScannedCode(code);
      setDuplicateModalData({
        canId: code,
        message:
          customMsg ||
          (isPlant
            ? 'This QR code has already been scanned and bottled. Each can can only be scanned once by the Plant.'
            : 'This QR code has already been scanned and delivered. Each can can only be scanned once by the Distributor.'),
      });
      flashHud('DUPLICATE', `⚠️ Already Scanned: ${code}`, code);
    },
    [isPlant, flashHud]
  );

  // Automatically request camera permission and reset session tracking on mount
  useEffect(() => {
    sessionScannedCodesRef.current.clear();
    frameGateRef.current.reset();
    suppressedCodesRef.current.clear();
    setDuplicateModalData(null);
    setGpsErrorModalData(null);
    setWrongPlantModalData(null);
    setIsRetryingGps(false);
    if (!hasPermission) {
      requestPermission();
    }
  }, [hasPermission, requestPermission]);

  // Request camera permission on button press
  const handleRequestPermission = useCallback(async () => {
    try {
      ReactNativeHapticFeedback.trigger('impactLight', { enableVibrateFallback: true });
      const granted = await requestPermission();
      if (!granted) {
        Linking.openSettings().catch(() => {});
      }
    } catch (e) {
      Linking.openSettings().catch(() => {});
    }
  }, [requestPermission]);

  // Continuous laser animation
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(laserAnim, {
          toValue: 1,
          duration: 1800,
          useNativeDriver: true,
        }),
        Animated.timing(laserAnim, {
          toValue: 0,
          duration: 1800,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [laserAnim]);

  // Trigger pulse animation & transient badge on scan
  const triggerScanFeedback = useCallback((code: string, newCount?: number) => {
    ReactNativeHapticFeedback.trigger('impactHeavy', {
      enableVibrateFallback: true,
      ignoreAndroidSystemSettings: false,
    });

    if (typeof newCount === 'number') {
      setSessionCount(newCount);
    }
    setLastScannedCode(code);

    // Pulse animation
    pulseAnim.setValue(1.25);
    Animated.spring(pulseAnim, {
      toValue: 1,
      friction: 4,
      tension: 60,
      useNativeDriver: true,
    }).start();

    // Show transient badge
    badgeAnim.setValue(1);
    Animated.timing(badgeAnim, {
      toValue: 0,
      duration: 1500,
      delay: 800,
      useNativeDriver: true,
    }).start();
  }, [pulseAnim, badgeAnim]);

  // Process a scanned code through extractCleanQrId and onScan
  const processCode = useCallback(
    async (rawVal: string, isManual = false) => {
      // Scanner is closing/closed: never start a scan from a frame decoded during exit.
      if (isClosingRef.current || !isMountedRef.current) return;
      // If modal dialog is currently showing, ignore camera stream until user dismisses
      if (duplicateModalData != null || gpsErrorModalData != null || wrongPlantModalData != null) return;
      // Frames are ignored while the operator is confirming completion of the batch.
      if (showCompleteConfirm && !isManual) return;

      const cleanCode = extractCleanQrId(rawVal) || String(rawVal).trim();
      if (!cleanCode || cleanCode.length < 1) return;
      const canonicalUrl = toCanonicalQrUrl(rawVal) || cleanCode;

      // Frame de-duplication (camera only; manual entry is always processed):
      //  1. a request for this code is running → drop the frame;
      //  2. the code triggered a scan less than 2.5 s ago → drop the frame.
      // Checked BEFORE the session-duplicate check, so repeat frames of a can that was just
      // accepted can never open a false "Already scanned" popup or call the API again.
      const frameKeys = [cleanCode, canonicalUrl];
      if (!isManual && !frameGateRef.current.canProcess(frameKeys)) return;

      if (!isManual) {
        const now = Date.now();
        const lastSeen = suppressedCodesRef.current.get(cleanCode);
        if (lastSeen !== undefined) {
          if (now - lastSeen < SUPPRESS_RELEASE_MS) {
            suppressedCodesRef.current.set(cleanCode, now);
            return;
          }
          suppressedCodesRef.current.delete(cleanCode);
        }
      }

      // If already verified or flagged duplicate in this session, immediately trigger Already Scanned popup
      if (!isManual && (sessionScannedCodesRef.current.has(cleanCode) || sessionScannedUrlsRef.current.has(canonicalUrl) || verifiedCanIdsRef.current.has(cleanCode))) {
        suppressedCodesRef.current.set(cleanCode, Date.now());
        showDuplicatePopup(cleanCode);
        return;
      }

      // Rapid scanning: different cans are verified in parallel (up to MAX_CONCURRENT_SCANS),
      // so the camera never sits idle waiting for one server reply. The same can is still
      // never sent twice (frame gate in-flight lock + cooldown above).
      if (!isManual && frameGateRef.current.activeCount() >= MAX_CONCURRENT_SCANS) return;

      frameGateRef.current.begin(frameKeys);
      setScanInFlight(true);
      try {

        const result = onScan(cleanCode);
        if (result && typeof (result as any).then === 'function') {
          const res = await result;
          // Closed while the request was in flight: the result belongs to a screen that is gone.
          if (isClosingRef.current || !isMountedRef.current) return;
          if (res) {
            // 1. GPS Required or Accuracy Insufficient
            const isGpsError =
              res.code === 'GPS_LOCATION_REQUIRED' ||
              res.code === 'GPS_INSUFFICIENT_ACCURACY' ||
              res.code === 'GPS_COORDINATES_REQUIRED' ||
              res.code === 'GPS_OUT_OF_BOUNDS' ||
              (res.success === false && /\bgps\b/i.test(res.message || ''));

            if (isGpsError && res.success === false) {
              sessionScannedCodesRef.current.delete(cleanCode);
              sessionScannedUrlsRef.current.delete(canonicalUrl);
              ReactNativeHapticFeedback.trigger('notificationError', { enableVibrateFallback: true });
              setLastScannedCode(cleanCode);
              flashHud('ERROR', res.message || 'GPS location required for verified scan.', cleanCode);
              setGpsErrorModalData({
                code: res.code || 'GPS_LOCATION_REQUIRED',
                canId: cleanCode,
                message: res.message || 'Real-time GPS location lock is required to verify physical scanning and prevent fraud.',
              });
              return;
            }

            // 2. Plant scan required (Distributor flow)
            const isPlantReq = res.plant_scan_required || res.code === 'PLANT_SCAN_REQUIRED';
            if (isPlantReq) {
              sessionScannedCodesRef.current.delete(cleanCode);
              sessionScannedUrlsRef.current.delete(canonicalUrl);
              ReactNativeHapticFeedback.trigger('notificationError', { enableVibrateFallback: true });
              setLastScannedCode(cleanCode);
              flashHud('ERROR', res.message || 'Plant scan pending — this QR has not been scanned by the Plant yet.', cleanCode);
              return;
            }

            // 3. Genuine Duplicate Check (rescan / already scanned)
            const isDup = Boolean(
              res.already_scanned ||
              res.is_rescan ||
              res.code === 'QR_ALREADY_SCANNED' ||
              (res.success === false && (res.message?.toLowerCase?.()?.includes('already') || res.code === 'ALREADY_SCANNED'))
            );

            if (isDup) {
              const dupCode = res.can_id || cleanCode;
              sessionScannedUrlsRef.current.add(canonicalUrl);
              sessionScannedCodesRef.current.add(cleanCode);
              sessionScannedCodesRef.current.add(dupCode);
              suppressedCodesRef.current.set(cleanCode, Date.now());
              showDuplicatePopup(dupCode, res.message);
              return;
            }

            // 4. Can belongs to another plant: retrying the same sticker can never succeed,
            // so show it once and ignore it while it stays in view.
            if (res.success === false && res.code === 'PLANT_MISMATCH') {
              suppressedCodesRef.current.set(cleanCode, Date.now());
              ReactNativeHapticFeedback.trigger('notificationError', { enableVibrateFallback: true });
              setLastScannedCode(cleanCode);
              setWrongPlantModalData({ canId: cleanCode, message: res.message || 'This can is allocated to a different plant.' });
              flashHud('ERROR', 'Wrong plant: this can is allocated to another plant', cleanCode);
              return;
            }

            // 4b. Can's delivery zone is assigned to another distributor: same rule — retrying
            // the sticker can never succeed, so explain it once in a popup (the full message,
            // not a truncated banner) and ignore the can while it stays in view.
            if (res.success === false && res.code === 'DISTRIBUTOR_NOT_ASSIGNED') {
              suppressedCodesRef.current.set(cleanCode, Date.now());
              ReactNativeHapticFeedback.trigger('notificationError', { enableVibrateFallback: true });
              setLastScannedCode(cleanCode);
              setWrongPlantModalData({
                canId: cleanCode,
                title: 'Not Your Delivery Zone',
                message: res.message || 'This can belongs to a delivery zone assigned to another distributor.',
              });
              flashHud('ERROR', 'Not your delivery zone', cleanCode);
              return;
            }

            // 5. Other failure
            if (res.success === false) {
              sessionScannedCodesRef.current.delete(cleanCode);
              sessionScannedUrlsRef.current.delete(canonicalUrl);
              ReactNativeHapticFeedback.trigger('notificationError', { enableVibrateFallback: true });
              setLastScannedCode(cleanCode);
              flashHud('ERROR', res.message || 'Scan verification failed.', cleanCode);
              return;
            }

            // 6. Verification Success
            const canId = res.can_id || cleanCode;
            sessionScannedCodesRef.current.add(cleanCode);
            sessionScannedCodesRef.current.add(canId);
            sessionScannedUrlsRef.current.add(canonicalUrl);
            verifiedCanIdsRef.current.add(cleanCode);
            verifiedCanIdsRef.current.add(canId);
            // Keep the accepted can quiet while it stays in view (no false duplicate popup).
            suppressedCodesRef.current.set(cleanCode, Date.now());
            sessionVerifiedRef.current.add(String(canId));
            triggerScanFeedback(canId, sessionVerifiedRef.current.size);
            flashHud('SUCCESS', `✓ Can ${canId} Verified`, canId);
          } else {
            // No result means the scan was not processed (handler busy or failed): never count
            // it as verified, so the next read of this can is a real attempt, not a duplicate.
            ReactNativeHapticFeedback.trigger('notificationError', { enableVibrateFallback: true });
            flashHud('ERROR', 'Scan not recorded — hold the QR steady to retry', cleanCode);
          }
        } else {
          // Synchronous handler with no result to inspect: same rule — nothing is counted.
          flashHud('ERROR', 'Scan not recorded — hold the QR steady to retry', cleanCode);
        }
      } catch (err: any) {
        if (isClosingRef.current || !isMountedRef.current) return;
        const errCode = err?.response?.data?.code || '';
        const errMsg = err?.response?.data?.message || err?.message || '';
        const isGpsErr =
          errCode === 'GPS_LOCATION_REQUIRED' ||
          errCode === 'GPS_INSUFFICIENT_ACCURACY' ||
          errCode === 'GPS_COORDINATES_REQUIRED' ||
          errCode === 'GPS_OUT_OF_BOUNDS' ||
          /\bgps\b/i.test(errMsg);

        if (isGpsErr) {
          sessionScannedCodesRef.current.delete(cleanCode);
          sessionScannedUrlsRef.current.delete(canonicalUrl);
          ReactNativeHapticFeedback.trigger('notificationError', { enableVibrateFallback: true });
          setLastScannedCode(cleanCode);
          flashHud('ERROR', errMsg || 'GPS location required for verified scan.', cleanCode);
          setGpsErrorModalData({
            code: errCode || 'GPS_LOCATION_REQUIRED',
            canId: cleanCode,
            message: errMsg || 'Real-time GPS location lock is required to verify physical scanning and prevent fraud.',
          });
          return;
        }

        const isPlantRequired =
          errCode === 'PLANT_SCAN_REQUIRED' ||
          errMsg.toLowerCase().includes('plant scan');

        if (isPlantRequired) {
          sessionScannedCodesRef.current.delete(cleanCode);
          sessionScannedUrlsRef.current.delete(canonicalUrl);
          ReactNativeHapticFeedback.trigger('notificationError', { enableVibrateFallback: true });
          setLastScannedCode(cleanCode);
          flashHud('ERROR', errMsg || 'Plant scan pending — this QR has not been scanned by the Plant yet.', cleanCode);
          return;
        }

        const isDup =
          err?.response?.status === 409 ||
          err?.response?.data?.already_scanned ||
          errCode === 'QR_ALREADY_SCANNED' ||
          errMsg.toLowerCase().includes('already');

        if (isDup) {
          sessionScannedUrlsRef.current.add(canonicalUrl);
          sessionScannedCodesRef.current.add(cleanCode);
          showDuplicatePopup(cleanCode, errMsg);
        } else {
          sessionScannedCodesRef.current.delete(cleanCode);
          sessionScannedUrlsRef.current.delete(canonicalUrl);
          ReactNativeHapticFeedback.trigger('notificationError', { enableVibrateFallback: true });
          flashHud('ERROR', errMsg || 'Scan verification failed', cleanCode);
        }
      } finally {
        frameGateRef.current.end(frameKeys);
        if (isMountedRef.current) setScanInFlight(frameGateRef.current.hasInFlight());
      }
    },
    [duplicateModalData, gpsErrorModalData, wrongPlantModalData, showCompleteConfirm, onScan, showDuplicatePopup, triggerScanFeedback, flashHud]
  );

  processCodeRef.current = processCode;

  const handleRetryGps = useCallback(async () => {
    try {
      setIsRetryingGps(true);
      ReactNativeHapticFeedback.trigger('impactMedium', { enableVibrateFallback: true });
      const granted = await requestLocationPermission();
      if (!granted) {
        setIsRetryingGps(false);
        Linking.openSettings().catch(() => {});
        return;
      }
      const coords = await refreshLocationPosition();
      setIsRetryingGps(false);
      const pendingCode = gpsErrorModalData?.canId;
      setGpsErrorModalData(null);
      if (coords && pendingCode && processCodeRef.current) {
        processCodeRef.current(pendingCode, true);
      }
    } catch (e) {
      setIsRetryingGps(false);
      setGpsErrorModalData(null);
    }
  }, [requestLocationPermission, refreshLocationPosition, gpsErrorModalData]);

  const handleDismissGpsModal = useCallback(() => {
    ReactNativeHapticFeedback.trigger('impactLight', { enableVibrateFallback: true });
    setGpsErrorModalData(null);
  }, []);

  // VisionCamera code scanner strictly for physical QR codes inside the scanning reticle
  const codeScanner = useCodeScanner({
    codeTypes: ['qr'],
    onCodeScanned: (codes, frame) => {
      // Ignore frames delivered after the operator started closing the scanner.
      if (isClosingRef.current || !isMountedRef.current) return;
      if (!codes || codes.length === 0) return;
      for (const c of codes) {
        if (c?.value && typeof c.value === 'string' && c.value.trim().length >= 3) {
          // If frame information is available from VisionCamera, verify it is roughly centered in the viewfinder
          if (c.frame && frame && frame.width && frame.height) {
            const codeCenterX = c.frame.x + c.frame.width / 2;
            const codeCenterY = c.frame.y + c.frame.height / 2;
            const normX = codeCenterX / frame.width;
            const normY = codeCenterY / frame.height;
            // Only accept if within central scanning placeholder region
            if (normX < 0.10 || normX > 0.90 || normY < 0.10 || normY > 0.90) {
              continue;
            }
          }
          processCode(c.value);
          break;
        }
      }
    },
  });

  const handleCompleteScanning = useCallback(() => {
    if (isClosingRef.current) return;
    beginClose();
    ReactNativeHapticFeedback.trigger('notificationSuccess', { enableVibrateFallback: true });
    if (onComplete) {
      onComplete(sessionCount);
    } else {
      onClose();
    }
  }, [sessionCount, onComplete, onClose, beginClose]);

  /** "Complete Scanning" / exit: confirm with the live count before finalizing the batch. */
  const requestCompleteScanning = useCallback(() => {
    if (isClosingRef.current) return;
    ReactNativeHapticFeedback.trigger('impactMedium', { enableVibrateFallback: true });
    setDuplicateModalData(null);
    setWrongPlantModalData(null);
    // Nothing verified and nothing still being checked: there is no batch to confirm, so
    // just exit (no "Complete Scanning? 0 cans" popup).
    if (sessionVerifiedRef.current.size === 0 && !frameGateRef.current.hasInFlight()) {
      handleClose();
      return;
    }
    setShowCompleteConfirm(true);
  }, [handleClose]);

  const confirmCompleteScanning = useCallback(() => {
    if (scanInFlight) return; // wait until the last can's result is in
    setShowCompleteConfirm(false);
    handleCompleteScanning();
  }, [scanInFlight, handleCompleteScanning]);

  const handleSwitchCamera = useCallback(() => {
    ReactNativeHapticFeedback.trigger('selection', { enableVibrateFallback: true });
    setCameraPosition((prev) => (prev === 'back' ? 'front' : 'back'));
    setTorch(false);
  }, []);

  const handleToggleTorch = useCallback(() => {
    ReactNativeHapticFeedback.trigger('selection', { enableVibrateFallback: true });
    setTorch((prev) => !prev);
  }, []);

  const handleSimulateBurst = useCallback(
    async (count: number = 1) => {
      ReactNativeHapticFeedback.trigger('impactHeavy', { enableVibrateFallback: true });

      if (count === 1) {
        const generatedCode = isPlant
          ? `WA-PLT-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 8999 + 1000)}`
          : `CAN-60000${Math.floor(Math.random() * 9 + 1)}-${Math.floor(Math.random() * 89999 + 10000)}`;
        processCode(generatedCode, true);
        return;
      }

      if (onSimulateBulk) {
        try {
          await onSimulateBulk(count);
          setSessionCount((prev) => prev + count);
          flashHud('SUCCESS', `✓ +${count.toLocaleString()} Cans Bulk Logged`);
          return;
        } catch (e) {}
      }

      for (let i = 0; i < count; i++) {
        const generatedCode = isPlant
          ? `WA-PLT-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 8999 + 1000)}`
          : `CAN-60000${Math.floor(Math.random() * 9 + 1)}-${Math.floor(Math.random() * 89999 + 10000)}`;
        setTimeout(() => {
          processCode(generatedCode, true);
        }, i * 160);
      }
    },
    [onSimulateBulk, isPlant, processCode, flashHud]
  );


  const formattedTitle = formatCampaignTitle(activeCampaignTitle);

  // ── 1. CLEAN CAMERA ACCESS PERMISSION SCREEN FIRST (Before Showing QR Screen) ──
  if (!hasPermission && !isSimMode) {
    return (
      <Modal
        visible={true}
        animationType="fade"
        transparent={false}
        onRequestClose={onClose}
        statusBarTranslucent
      >
        <View style={styles.permissionScreenContainer}>
          <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

          {/* Floating Top Close Bar */}
          <SafeAreaView style={styles.permissionTopSafeArea}>
            <View style={styles.permissionTopHeader}>
              <View style={styles.burstBadge}>
                <View style={styles.liveWhiteDot} />
                <Text style={styles.burstBadgeText}>{title.toUpperCase()}</Text>
              </View>

              <NativePressable
                style={styles.floatingCircleBtn}
                onPress={handleClose}
                hapticType="impactLight"
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <X color="#FFFFFF" size={18} />
              </NativePressable>
            </View>
          </SafeAreaView>

          {/* Centered Hero Content */}
          <View style={styles.permissionHeroBody}>
            <View style={styles.permissionIconRing}>
              <View style={styles.permissionIconCircle}>
                <CameraIcon size={38} color="#10B981" strokeWidth={2.2} />
              </View>
            </View>

            <Text style={styles.permissionTitle}>Camera Access Required</Text>
            <Text style={styles.permissionSub}>
              Offfline needs camera access to scan physical QR codes on bottles and verify production batches in real time.
            </Text>

            {/* Action Buttons */}
            <View style={styles.permissionActionsWrap}>
              <NativePressable
                style={styles.allowCameraPrimaryBtn}
                onPress={handleRequestPermission}
                hapticType="impactMedium"
                scaleActive={0.96}
              >
                <CameraIcon size={18} color="#FFFFFF" />
                <Text style={styles.allowCameraPrimaryBtnText}>Allow Camera Access</Text>
              </NativePressable>

              <NativePressable
                style={styles.continueSimSecondaryBtn}
                onPress={() => {
                  ReactNativeHapticFeedback.trigger('selection', { enableVibrateFallback: true });
                  setIsSimMode(true);
                }}
                hapticType="selection"
                scaleActive={0.96}
              >
                <Sparkles size={16} color="#94A3B8" />
                <Text style={styles.continueSimSecondaryBtnText}>Continue with Test Scanner</Text>
              </NativePressable>
            </View>
          </View>
        </View>
      </Modal>
    );
  }

  // ── 2. LIVE CAMERA / BURST QR SCANNER SCREEN ──
  return (
    <Modal
      visible={true}
      animationType="fade"
      transparent={false}
      onRequestClose={() => (showCompleteConfirm ? setShowCompleteConfirm(false) : requestCompleteScanning())}
      statusBarTranslucent
    >
      <View style={styles.scannerModalOverlay}>
        <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

        {/* Fullscreen Camera Stream */}
        {hasPermission && cameraDevice != null ? (
          <VisionCamera
            style={StyleSheet.absoluteFill}
            device={cameraDevice}
            format={cameraFormat}
            isActive={cameraActive}
            codeScanner={codeScanner}
            torch={torch && cameraPosition === 'back' ? 'on' : 'off'}
            enableZoomGesture
          />
        ) : (
          <View style={styles.simBgCanvas} />
        )}

        {/* ── 1. MINIMAL FLOATING TOP HEADER ── */}
        <SafeAreaView style={styles.floatingHeaderSafeArea}>
          <View style={styles.floatingHeaderContainer}>
            <View style={styles.headerTitleWrap}>
              <View style={styles.burstBadge}>
                <View style={styles.liveWhiteDot} />
                <Text style={styles.burstBadgeText}>{title.toUpperCase()}</Text>
              </View>
            </View>

            <View style={styles.floatingHeaderActions}>
              {hasPermission && (
                <>
                  <NativePressable
                    style={styles.floatingCircleBtn}
                    onPress={handleToggleTorch}
                    hapticType="selection"
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    {torch ? <Flashlight color="#D6B477" size={17} /> : <FlashlightOff color="#F5F1E8" size={17} />}
                  </NativePressable>

                  <NativePressable
                    style={styles.floatingCircleBtn}
                    onPress={handleSwitchCamera}
                    hapticType="selection"
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <SwitchCamera color="#F5F1E8" size={17} />
                  </NativePressable>
                </>
              )}

              <NativePressable
                style={styles.floatingCircleBtn}
                onPress={requestCompleteScanning}
                hapticType="impactLight"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X color="#F5F1E8" size={17} />
              </NativePressable>
            </View>
          </View>
        </SafeAreaView>

        {/* ── 2. MINIMAL CENTER RETICLE VIEWFINDER & HUD ── */}
        <View style={styles.scannerBody} pointerEvents="box-none">
          {/* Minimal 4-Corner Viewfinder Reticle */}
          <View style={styles.viewfinderFrame} pointerEvents="box-none">
            <View style={[styles.cornerBracket, styles.cornerTopLeft, hudFeedback.status === 'DUPLICATE' && styles.cornerBracketWarning]} />
            <View style={[styles.cornerBracket, styles.cornerTopRight, hudFeedback.status === 'DUPLICATE' && styles.cornerBracketWarning]} />
            <View style={[styles.cornerBracket, styles.cornerBottomLeft, hudFeedback.status === 'DUPLICATE' && styles.cornerBracketWarning]} />
            <View style={[styles.cornerBracket, styles.cornerBottomRight, hudFeedback.status === 'DUPLICATE' && styles.cornerBracketWarning]} />

            {/* Subtle Scanning Laser Beam (Offfline Signature Warm Gold) */}
            <Animated.View
              style={[
                styles.laserLine,
                {
                  transform: [
                    {
                      translateY: laserAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [12, SCAN_FRAME_SIZE - 12],
                      }),
                    },
                  ],
                },
              ]}
            />
          </View>

          {/* Dynamic Status / Guidance Pill */}
          <Animated.View
            style={[
              styles.sessionCounterChip,
              hudFeedback.status === 'SUCCESS' && styles.sessionCounterChipSuccess,
              hudFeedback.status === 'DUPLICATE' && styles.sessionCounterChipWarning,
              hudFeedback.status === 'ERROR' && styles.sessionCounterChipError,
              hudFeedback.status === 'IDLE' && sessionCount > 0 && styles.sessionCounterChipActive,
              { transform: [{ scale: pulseAnim }] },
            ]}
          >
            {hudFeedback.status === 'SUCCESS' ? (
              <CheckCircle2 size={13} color="#10B981" />
            ) : hudFeedback.status === 'DUPLICATE' ? (
              <AlertTriangle size={13} color="#F59E0B" />
            ) : hudFeedback.status === 'ERROR' ? (
              <ShieldAlert size={13} color="#EF4444" />
            ) : sessionCount > 0 ? (
              <CheckCircle2 size={13} color="#10B981" />
            ) : (
              <View style={styles.guidanceDot} />
            )}
            <Text
              style={[
                styles.sessionCounterText,
                hudFeedback.status === 'SUCCESS' && styles.sessionCounterTextSuccess,
                hudFeedback.status === 'DUPLICATE' && styles.sessionCounterTextWarning,
                hudFeedback.status === 'ERROR' && styles.sessionCounterTextError,
                hudFeedback.status === 'IDLE' && sessionCount > 0 && styles.sessionCounterTextActive,
              ]}
              numberOfLines={1}
            >
              {hudFeedback.status !== 'IDLE'
                ? hudFeedback.message
                : sessionCount === 0
                ? 'Align QR code within frame'
                : `${sessionCount} ${sessionCount === 1 ? 'Can' : 'Cans'} Verified`}
            </Text>
          </Animated.View>

          {/* Minimal Last Scanned Code Pill */}
          {lastScannedCode && (
            <Animated.View
              style={[
                styles.lastScanPill,
                hudFeedback.status === 'DUPLICATE' ? styles.lastScanPillWarning : styles.lastScanPillSuccess,
                { opacity: badgeAnim },
              ]}
            >
              {hudFeedback.status === 'DUPLICATE' ? (
                <AlertTriangle size={11} color="#F59E0B" />
              ) : (
                <Check size={11} color="#A7F3D0" />
              )}
              <Text
                style={[
                  styles.lastScanText,
                  hudFeedback.status === 'DUPLICATE' ? styles.lastScanTextWarning : styles.lastScanTextSuccess,
                ]}
                numberOfLines={1}
              >
                {hudFeedback.status === 'DUPLICATE' ? `⚠️ ALREADY SCANNED: ${lastScannedCode}` : lastScannedCode}
              </Text>
            </Animated.View>
          )}
        </View>

        {/* ── 3. UNIFIED LIQUID GLASS CONTROL DOCK ── */}
        <SafeAreaView style={styles.bottomDockSafeArea}>
          <View style={styles.unifiedControlDock}>
            {/* Subtle Specular Shine on top edge */}
            <View style={styles.dockSpecularShine} pointerEvents="none" />

            {/* Viewfinder Guidance Indicator */}
            <View style={styles.scannerGuidanceCluster}>
              <QrCode size={16} color="#D6B477" />
              <Text style={styles.scannerGuidanceText} numberOfLines={1}>
                {sessionCount > 0 ? `${sessionCount} ${sessionCount === 1 ? 'Can' : 'Cans'} Scanned` : 'Scan QR on Bottle'}
              </Text>
            </View>

            {/* Subtle Vertical Glass Separator */}
            <View style={styles.dockDivider} />

            {/* Integrated Done / Complete Action */}
            <TouchableOpacity
              style={[
                styles.dockActionBtn,
                sessionCount > 0 ? styles.dockActionBtnActive : styles.dockActionBtnEmpty,
              ]}
              onPress={requestCompleteScanning}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={`Complete scanning, ${sessionCount} ${sessionCount === 1 ? 'can' : 'cans'} scanned`}
            >
              {sessionCount > 0 ? (
                <>
                  <Check size={15} color="#FFFFFF" strokeWidth={2.6} />
                  <Text style={styles.dockActionTextActive} numberOfLines={1}>
                    Complete ({sessionCount})
                  </Text>
                </>
              ) : (
                <Text style={styles.dockActionTextEmpty} numberOfLines={1}>
                  Complete
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </SafeAreaView>

        {/* ── 4. PROMINENT ALREADY SCANNED DUPLICATE POPUP MODAL ── */}
        {duplicateModalData && (
          <View style={styles.duplicateModalBackdrop}>
            <View style={styles.duplicateModalCard}>
              <View style={styles.duplicateIconSquircle}>
                <AlertTriangle size={34} color="#D97706" strokeWidth={2.5} />
              </View>

              <Text style={styles.duplicateModalHeader}>Already Scanned</Text>

              <View style={styles.duplicateCodePill}>
                <QrCode size={13} color="#D97706" />
                <Text style={styles.duplicateCodePillText} numberOfLines={1}>
                  {duplicateModalData.canId}
                </Text>
              </View>

              <Text style={styles.duplicateModalBodyText}>
                {duplicateModalData.message}
              </Text>

              <View style={styles.duplicateActionsRow}>
                <TouchableOpacity
                  style={styles.duplicateScanNextButton}
                  onPress={() => {
                    ReactNativeHapticFeedback.trigger('impactLight', { enableVibrateFallback: true });
                    suppressedCodesRef.current.set(duplicateModalData.canId, Date.now());
                    setDuplicateModalData(null);
                  }}
                  activeOpacity={0.82}
                >
                  <Text style={styles.duplicateScanNextButtonText}>Scan Next Bottle</Text>
                  <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.4} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.duplicateDismissButton}
                  onPress={() => {
                    ReactNativeHapticFeedback.trigger('impactLight', { enableVibrateFallback: true });
                    setDuplicateModalData(null);
                    requestCompleteScanning();
                  }}
                  activeOpacity={0.82}
                >
                  <Text style={styles.duplicateDismissButtonText}>Done Scanning</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* ── 4b. CAN ALLOCATED TO ANOTHER PLANT ── */}
        {wrongPlantModalData && (
          <View style={styles.duplicateModalBackdrop}>
            <View style={[styles.duplicateModalCard, styles.wrongPlantModalCard]}>
              <View style={[styles.duplicateIconSquircle, styles.wrongPlantIconSquircle]}>
                <AlertTriangle size={34} color="#DC2626" strokeWidth={2.5} />
              </View>

              <Text style={[styles.duplicateModalHeader, styles.wrongPlantHeader]}>{wrongPlantModalData.title || "Not Your Plant's Can"}</Text>

              <View style={styles.duplicateCodePill}>
                <QrCode size={13} color="#D97706" />
                <Text style={styles.duplicateCodePillText} numberOfLines={1}>
                  {wrongPlantModalData.canId}
                </Text>
              </View>

              <Text style={styles.duplicateModalBodyText}>
                {wrongPlantModalData.message}
                {'\n\n'}This QR sticker belongs to another plant's campaign. The Active Plant Zone only filters the dashboard by area; it does not change which plant a can is allocated to.
              </Text>

              <View style={styles.duplicateActionsRow}>
                <TouchableOpacity
                  style={styles.duplicateScanNextButton}
                  onPress={() => {
                    ReactNativeHapticFeedback.trigger('impactLight', { enableVibrateFallback: true });
                    suppressedCodesRef.current.set(wrongPlantModalData.canId, Date.now());
                    setWrongPlantModalData(null);
                  }}
                  activeOpacity={0.82}
                >
                  <Text style={styles.duplicateScanNextButtonText}>Scan Next Bottle</Text>
                  <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.4} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.duplicateDismissButton}
                  onPress={() => {
                    ReactNativeHapticFeedback.trigger('impactLight', { enableVibrateFallback: true });
                    setWrongPlantModalData(null);
                    requestCompleteScanning();
                  }}
                  activeOpacity={0.82}
                >
                  <Text style={styles.duplicateDismissButtonText}>Done Scanning</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* ── 4c. COMPLETE SCANNING CONFIRMATION (live session count) ── */}
        {showCompleteConfirm && (
          <View style={styles.duplicateModalBackdrop}>
            <View style={styles.duplicateModalCard}>
              <View style={[styles.duplicateIconSquircle, styles.completeIconSquircle]}>
                <CheckCircle2 size={34} color="#059669" strokeWidth={2.4} />
              </View>

              <Text style={styles.duplicateModalHeader}>Complete Scanning?</Text>

              <Text style={styles.completeCountValue} accessibilityLiveRegion="polite">
                {sessionCount.toLocaleString()}
              </Text>
              <Text style={styles.completeCountLabel}>
                {sessionCount === 1 ? 'can verified this session' : 'cans verified this session'}
              </Text>

              <Text style={styles.duplicateModalBodyText}>
                {scanInFlight
                  ? 'Finishing the last scan… the count updates as soon as the server confirms it.'
                  : sessionCount > 0
                  ? `This finalizes the batch of ${sessionCount.toLocaleString()} verified ${sessionCount === 1 ? 'can' : 'cans'} and closes the scanner.`
                  : 'No cans have been verified in this session. You can keep scanning or exit the scanner.'}
              </Text>

              <View style={styles.duplicateActionsRow}>
                <TouchableOpacity
                  style={[styles.duplicateScanNextButton, scanInFlight && styles.completeButtonDisabled]}
                  onPress={confirmCompleteScanning}
                  disabled={scanInFlight}
                  activeOpacity={0.82}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: scanInFlight }}
                >
                  <Check size={16} color="#FFFFFF" strokeWidth={2.6} />
                  <Text style={styles.duplicateScanNextButtonText}>
                    {sessionCount > 0 ? `Complete Batch (${sessionCount.toLocaleString()})` : 'Exit Scanner'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.duplicateDismissButton}
                  onPress={() => {
                    ReactNativeHapticFeedback.trigger('impactLight', { enableVibrateFallback: true });
                    setShowCompleteConfirm(false);
                  }}
                  activeOpacity={0.82}
                  accessibilityRole="button"
                >
                  <Text style={styles.duplicateDismissButtonText}>Keep Scanning</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* ── 5. PROMINENT GPS LOCATION REQUIRED POPUP MODAL ── */}
        {gpsErrorModalData && (
          <View style={styles.duplicateModalBackdrop}>
            <View style={[styles.duplicateModalCard, styles.gpsModalCard]}>
              <View style={[styles.duplicateIconSquircle, styles.gpsIconSquircle]}>
                <MapPin size={34} color="#00E5FF" strokeWidth={2.4} />
              </View>

              <Text style={[styles.duplicateModalHeader, styles.gpsModalHeader]}>
                {gpsErrorModalData.code === 'GPS_INSUFFICIENT_ACCURACY'
                  ? 'High-Accuracy GPS Required'
                  : 'Location Access Required'}
              </Text>

              {gpsErrorModalData.canId ? (
                <View style={[styles.duplicateCodePill, styles.gpsCodePill]}>
                  <QrCode size={13} color="#00E5FF" />
                  <Text style={[styles.duplicateCodePillText, styles.gpsCodePillText]} numberOfLines={1}>
                    {gpsErrorModalData.canId}
                  </Text>
                </View>
              ) : null}

              <Text style={styles.duplicateModalBodyText}>
                {gpsErrorModalData.message ||
                  'Real-time GPS location lock is required to verify physical scanning and prevent fraud. Please enable location permissions and high-accuracy GPS.'}
              </Text>

              <View style={styles.duplicateActionsRow}>
                <TouchableOpacity
                  style={[styles.duplicateScanNextButton, styles.gpsRetryButton]}
                  onPress={handleRetryGps}
                  activeOpacity={0.82}
                  disabled={isRetryingGps}
                >
                  <Navigation size={16} color="#FFFFFF" strokeWidth={2.4} />
                  <Text style={styles.duplicateScanNextButtonText}>
                    {isRetryingGps ? 'Acquiring GPS...' : 'Grant Access & Retry'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.duplicateDismissButton}
                  onPress={handleDismissGpsModal}
                  activeOpacity={0.82}
                >
                  <Text style={styles.duplicateDismissButtonText}>Dismiss</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  wrongPlantModalCard: {
    borderColor: '#DC2626',
    shadowColor: '#DC2626',
  },
  wrongPlantIconSquircle: {
    backgroundColor: 'rgba(220, 38, 38, 0.14)',
    borderColor: 'rgba(220, 38, 38, 0.4)',
  },
  wrongPlantHeader: {
    color: '#F87171',
  },
  // ── Permission Screen Styles ──
  permissionScreenContainer: {
    flex: 1,
    backgroundColor: '#0A141A',
    justifyContent: 'space-between',
  },
  permissionTopSafeArea: {
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 20 : 10,
  },
  permissionTopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  permissionHeroBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  permissionIconRing: {
    width: 90,
    height: 90,
    borderRadius: 34,
    backgroundColor: 'rgba(5, 107, 74, 0.12)',
    borderWidth: 1.5,
    borderColor: 'rgba(5, 107, 74, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    shadowColor: '#056B4A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  permissionIconCircle: {
    width: 66,
    height: 66,
    borderRadius: 24,
    backgroundColor: '#056B4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#F5F1E8',
    letterSpacing: -0.3,
    textAlign: 'center',
    marginBottom: 10,
  },
  permissionSub: {
    fontSize: 14.5,
    color: '#A8B0B3',
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 320,
    marginBottom: 20,
  },
  permissionCampaignPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: 'rgba(214, 180, 119, 0.25)',
    marginBottom: 32,
    maxWidth: 280,
  },
  permissionCampaignPillText: {
    color: '#D6B477',
    fontSize: 12.5,
    fontWeight: '600',
  },
  permissionActionsWrap: {
    width: '100%',
    maxWidth: 320,
    gap: 12,
  },
  allowCameraPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#056B4A',
    borderRadius: 16,
    paddingVertical: 15,
    shadowColor: '#056B4A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  allowCameraPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  continueSimSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  continueSimSecondaryBtnText: {
    color: '#F5F1E8',
    fontSize: 13.5,
    fontWeight: '600',
  },

  // ── Scanner Screen Styles ──
  scannerModalOverlay: {
    flex: 1,
    backgroundColor: '#0A141A',
  },
  simBgCanvas: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0A141A',
  },
  floatingHeaderSafeArea: {
    zIndex: 10,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 20 : 0,
  },
  floatingHeaderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  headerTitleWrap: {
    flex: 1,
    marginRight: 12,
  },
  burstBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveWhiteDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#FFFFFF',
  },
  burstBadgeText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  headerSubtitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  floatingHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  floatingCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(17, 28, 36, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  scannerBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  viewfinderFrame: {
    width: SCAN_FRAME_SIZE,
    height: SCAN_FRAME_SIZE,
    position: 'relative',
    overflow: 'hidden',
  },
  cornerBracket: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderColor: '#F5F1E8',
  },
  cornerBracketWarning: {
    borderColor: '#F59E0B',
  },
  cornerTopLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 3.5,
    borderLeftWidth: 3.5,
    borderTopLeftRadius: 18,
  },
  cornerTopRight: {
    top: 0,
    right: 0,
    borderTopWidth: 3.5,
    borderRightWidth: 3.5,
    borderTopRightRadius: 18,
  },
  cornerBottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3.5,
    borderLeftWidth: 3.5,
    borderBottomLeftRadius: 18,
  },
  cornerBottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomRightRadius: 18,
  },
  laserLine: {
    height: 2.5,
    backgroundColor: '#D6B477',
    shadowColor: '#D6B477',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 8,
    elevation: 6,
    borderRadius: 1.25,
    marginHorizontal: 16,
  },
  sessionCounterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(17, 28, 36, 0.88)',
    paddingHorizontal: 16,
    paddingVertical: 7.5,
    borderRadius: 9999,
    marginTop: 22,
    borderWidth: 1,
    borderColor: 'rgba(214, 180, 119, 0.25)',
  },
  sessionCounterChipActive: {
    backgroundColor: 'rgba(5, 107, 74, 0.90)',
    borderColor: 'rgba(167, 243, 208, 0.5)',
  },
  sessionCounterChipSuccess: {
    backgroundColor: 'rgba(5, 107, 74, 0.95)',
    borderColor: '#10B981',
  },
  sessionCounterChipWarning: {
    backgroundColor: 'rgba(180, 83, 9, 0.95)',
    borderColor: '#F59E0B',
  },
  sessionCounterChipError: {
    backgroundColor: 'rgba(185, 28, 28, 0.95)',
    borderColor: '#EF4444',
  },
  guidanceDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#D6B477',
  },
  sessionCounterText: {
    color: '#F5F1E8',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  sessionCounterTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  sessionCounterTextSuccess: {
    color: '#ECFDF5',
    fontWeight: '700',
  },
  sessionCounterTextWarning: {
    color: '#FEF3C7',
    fontWeight: '700',
  },
  sessionCounterTextError: {
    color: '#FEE2E2',
    fontWeight: '700',
  },
  lastScanPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 9999,
    marginTop: 8,
  },
  lastScanPillSuccess: {
    backgroundColor: 'rgba(5, 107, 74, 0.20)',
    borderColor: 'rgba(5, 107, 74, 0.45)',
  },
  lastScanPillWarning: {
    backgroundColor: 'rgba(180, 83, 9, 0.28)',
    borderColor: 'rgba(245, 158, 11, 0.65)',
  },
  lastScanText: {
    fontSize: 11.5,
    fontWeight: '600',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    letterSpacing: 0.5,
  },
  lastScanTextSuccess: {
    color: '#10B981',
  },
  lastScanTextWarning: {
    color: '#F59E0B',
    fontWeight: '700',
  },
  bottomDockSafeArea: {
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === 'ios' ? 24 : 18,
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },

  // ── Unified Minimal Liquid Glass Island Dock ──
  unifiedControlDock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 360,
    height: 52,
    backgroundColor: 'rgba(17, 28, 36, 0.92)',
    borderRadius: 26,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 6,
    paddingVertical: 5,
    position: 'relative',
    overflow: 'hidden',
    shadowColor: '#0A141A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
  },
  dockSpecularShine: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.20)',
  },
  multipliersCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  multiplierChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 38,
    paddingHorizontal: 11,
    borderRadius: 19,
    backgroundColor: 'rgba(25, 42, 52, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  multiplierText: {
    color: '#F5F1E8',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  dockDivider: {
    width: 1,
    height: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    marginHorizontal: 4,
  },
  dockActionBtn: {
    flex: 1,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 19,
    paddingHorizontal: 12,
  },
  dockActionBtnEmpty: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  dockActionBtnActive: {
    backgroundColor: '#056B4A',
    borderWidth: 1,
    borderColor: 'rgba(167, 243, 208, 0.45)',
    shadowColor: '#056B4A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 4,
  },
  dockActionTextEmpty: {
    color: '#F5F1E8',
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  dockActionTextActive: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },

  // ── Duplicate Already Scanned Modal Styles ──
  completeIconSquircle: {
    backgroundColor: 'rgba(5, 150, 105, 0.12)',
  },
  completeCountValue: {
    fontSize: 44,
    fontWeight: '800',
    color: '#059669',
    textAlign: 'center',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  completeCountLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 10,
  },
  completeButtonDisabled: {
    opacity: 0.5,
  },
  duplicateModalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(5, 10, 14, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    zIndex: 9999,
  },
  duplicateModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#131E24',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(217, 119, 6, 0.4)',
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 12,
  },
  duplicateIconSquircle: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: 'rgba(217, 119, 6, 0.15)',
    borderWidth: 1.5,
    borderColor: 'rgba(217, 119, 6, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  duplicateModalHeader: {
    fontSize: 20,
    fontWeight: '800',
    color: '#F59E0B',
    letterSpacing: -0.3,
    marginBottom: 10,
    textAlign: 'center',
  },
  duplicateCodePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(217, 119, 6, 0.12)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(217, 119, 6, 0.25)',
    marginBottom: 14,
    maxWidth: '90%',
  },
  duplicateCodePillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FCD34D',
    letterSpacing: 0.2,
  },
  duplicateModalBodyText: {
    fontSize: 14,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 22,
  },
  duplicateActionsRow: {
    width: '100%',
    gap: 10,
  },
  duplicateScanNextButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#D97706',
    paddingVertical: 13,
    borderRadius: 14,
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 3,
  },
  duplicateScanNextButtonText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.1,
  },
  duplicateDismissButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  duplicateDismissButtonText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#94A3B8',
  },
  scannerGuidanceCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  scannerGuidanceText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#E2E8F0',
    letterSpacing: -0.1,
  },
  // ── GPS Location Required Modal Styles ──
  gpsModalCard: {
    borderColor: 'rgba(0, 229, 255, 0.45)',
    shadowColor: '#00E5FF',
    shadowOpacity: 0.35,
  },
  gpsIconSquircle: {
    backgroundColor: 'rgba(0, 229, 255, 0.12)',
    borderColor: 'rgba(0, 229, 255, 0.35)',
  },
  gpsModalHeader: {
    color: '#00E5FF',
  },
  gpsCodePill: {
    backgroundColor: 'rgba(0, 229, 255, 0.1)',
    borderColor: 'rgba(0, 229, 255, 0.25)',
  },
  gpsCodePillText: {
    color: '#38BDF8',
  },
  gpsRetryButton: {
    backgroundColor: '#0284C7',
    shadowColor: '#0284C7',
  },
});

export default DashboardQRScannerModal;
