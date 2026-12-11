import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  View,
  BackHandler,
  Keyboard,
  Pressable,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  ActivityIndicator,
  Modal,
  Dimensions,
  Platform,
  StatusBar,
  Animated,
  TouchableWithoutFeedback,
  LayoutAnimation,
  UIManager,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  TrendingUp,
  Search,
  X,
  CheckCircle2,
  ShieldCheck,
  User,
  KeyRound,
  LogOut,
  Camera as CameraIcon,
  RotateCcw,
  Clock,
  Download,
  Truck,
  Sparkles,
  MapPin,
  SwitchCamera,
  Flashlight,
  FlashlightOff,
  ChevronDown,
  ChevronRight,
  Check,
  Building2,
  Mail,
  Phone,
  CreditCard,
  Lock,
  AlertCircle,
  Gauge,
  Tag,
  Layers,
  ExternalLink,
  Printer,
  Calendar,
  Landmark,
} from 'lucide-react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import { useAuth } from '../../context/AuthContext';
import { useAccess } from '../../context/BootstrapContext';
import { useLocation } from '../../context/LocationContext';
import { extractCleanQrId } from '../../utils/qrCode';
import { isDuplicateScanError } from '../../utils/scanErrors';
import { getBootstrapDashboardKey } from '../../store/bootstrapStore';
import { scansApi } from '../../api/scans';
import { settlementsApi } from '../../api/settlements';
import { authApi } from '../../api/auth';
import { api } from '../../api/client';
import { apiCache } from '../../api/cache';
import { NativePressable } from '../../components/common/NativePressable';
import { AppleButton } from '../../components/common/AppleButton';
import { DashboardQRScannerModal } from '../../components/DashboardQRScannerModal';
import { OffflineBrandWordmark } from '../../components/common/OffflineBrandWordmark';
import { AppleCelebrationToast, ToastData, ToastTone } from '../../components/common/AppleCelebrationToast';
import { TabErrorBoundary } from '../../components/common/TabErrorBoundary';
import { InlineError } from '../../components/common/DataStates';
import { normalizeApiError } from '../../utils/apiError';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { COLORS } from '../../constants/theme';
import {
  DeliveryOverviewHero,
  DistributorDashboardDock,
  ScanReportIllustration,
  type DistributorTab,
} from './DistributorDashboardBrand';
import ScanDateCalendar, { formatScanDay, getScanDay } from './ScanDateCalendar';
import {
  CONFIG,
  subscribeConfigChanges,
} from '../../constants/config';
import { subscribeRealtime } from '../../services/realtimeClient';
import {
  formatSettlementAmount,
  readDistributorSettlements,
  type DistributorSettlement as SettlementRecord,
} from './distributorSettlements';

const { width } = Dimensions.get('window');
const CIRCLE_SIZE = Math.min(64, Math.floor((width - 48) / 4));

// ── Custom Pixel-Perfect SVG Icons (Apple Minimalist Redesign) ──
const MapPinIcon = ({ size = 20, color = '#2563EB' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M12 2C8.13401 2 5 5.13401 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13401 15.866 2 12 2Z"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Circle cx="12" cy="9" r="2.8" stroke={color} strokeWidth="2.2" />
  </Svg>
);

const BottleBadgeIcon = ({ size = 20, color = '#0891B2' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="10" y="2" width="4" height="2" rx="0.8" fill={color} />
    <Path d="M10 4H14V6.2H10V4Z" fill={color} />
    <Path
      d="M8.2 7.2C7.5 7.9 7 9.1 7 10.5V19C7 20.6569 8.34315 22 10 22H14C15.6569 22 17 20.6569 17 19V10.5C17 9.1 16.5 7.9 15.8 7.2C15.2 6.6 14.2 6.2 14.2 6.2H9.8C9.8 6.2 8.8 6.6 8.2 7.2Z"
      fill={color}
    />
    <Rect x="9" y="11" width="6" height="6.5" rx="1.5" fill="#FFFFFF" fillOpacity={0.92} />
    <Path
      d="M12 12.6C12 12.6 10.6 14.1 10.6 15C10.6 15.77 11.23 16.4 12 16.4C12.77 16.4 13.4 15.77 13.4 15C13.4 14.1 12 12.6 12 12.6Z"
      fill={color}
    />
  </Svg>
);

const RupeeBadgeIcon = ({ size = 20, color = '#7C3AED' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M6 3H18M6 8H18M6 13L15 22M6 13H10C12.7614 13 15 10.7614 15 8C15 5.23858 12.7614 3 10 3"
      stroke={color}
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const cleanLocationDisplay = (loc?: string): string => {
  if (!loc) return '';
  return String(loc)
    .replace(/\s*\(undefined\)/gi, '')
    .replace(/\s*undefined/gi, '')
    .replace(/,\s*,/g, ',')
    .trim();
};

// ── Apple Shimmer Skeleton Block ──
const ShimmerBlock: React.FC<{ style?: any; borderRadius?: number }> = ({
  style,
  borderRadius = 8,
}) => {
  const shimmerAnim = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 0.85,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0.35,
          duration: 750,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [shimmerAnim]);

  return (
    <Animated.View
      style={[
        {
          backgroundColor: '#E2E8F0',
          borderRadius,
          opacity: shimmerAnim,
        },
        style,
      ]}
    />
  );
};

function DeliveryMetric({ icon, detail, value, label, loading, stacked }: {
  icon: React.ReactNode;
  detail?: string;
  value: string;
  label: string;
  loading: boolean;
  stacked: boolean;
}) {
  return (
    <View style={[styles.metric, !stacked && styles.metricInline]} accessibilityState={loading ? { busy: true } : undefined}>
      <View style={styles.metricIcon} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {icon}
      </View>
      <Text style={styles.metricLabel}>{label}</Text>
      {loading ? (
        <ShimmerBlock style={styles.metricSkeleton} borderRadius={5} />
      ) : (
        <>
          <Text style={styles.metricValue}>{value}</Text>
          {detail && <Text style={styles.metricDetail}>{detail}</Text>}
        </>
      )}
    </View>
  );
}

// ── Apple Scan Card Skeleton Placeholder ──
const ScanCardSkeleton = () => (
  <View style={styles.scanCard}>
    <View style={styles.scanCardLeft}>
      <View style={{ flex: 1, gap: 6 }}>
        <ShimmerBlock style={{ width: '52%', height: 15 }} borderRadius={5} />
        <ShimmerBlock style={{ width: '68%', height: 12 }} borderRadius={4} />
      </View>
    </View>
    <View style={{ alignItems: 'flex-end', gap: 6 }}>
      <ShimmerBlock style={{ width: 64, height: 14 }} borderRadius={4} />
      <ShimmerBlock style={{ width: 38, height: 12 }} borderRadius={4} />
    </View>
  </View>
);

const formatCampaignTitle = (title: string) => {
  if (!title) return '';
  const clean = String(title).trim();
  if (clean.startsWith('CMP_') || clean.startsWith('CAMP_') || clean.startsWith('REQ_')) {
    return clean.replace(/^(CMP_|CAMP_|REQ_)/, '').replace(/_/g, ' ');
  }
  return clean;
};

// ── Apple Settlement Card Skeleton Placeholder ──
const SettlementCardSkeleton = () => (
  <View style={styles.settlementCardSkeleton}>
    <View style={{ flex: 1, gap: 5, marginRight: 10 }}>
      <ShimmerBlock style={{ width: '60%', height: 14 }} borderRadius={4} />
      <ShimmerBlock style={{ width: '38%', height: 11 }} borderRadius={3} />
    </View>
    <View style={{ alignItems: 'flex-end', gap: 5 }}>
      <ShimmerBlock style={{ width: 60, height: 14 }} borderRadius={4} />
      <ShimmerBlock style={{ width: 48, height: 18 }} borderRadius={9} />
    </View>
  </View>
);

interface ScanRecord {
  id: string;
  can_id: string;
  campaign_title: string;
  campaignId: string;
  brandName: string;
  location_name: string;
  scanDay: string;
  deliveryTime: string;
  status: string;
}

function mapDistributorScan(scan: any, index: number, fromAudit = false): ScanRecord {
  const scannedAt = scan.scanned_at;
  return {
    id: scan.id || scan._id || scan.scan_id || (fromAudit ? 'AUD_' : 'SCN_') + index,
    can_id: scan.can_id || scan.qr_id || (fromAudit ? 'CAN-000' + index : 'CAN-' + String(index).padStart(5, '0')),
    campaign_title: scan.campaign_name || scan.campaign_title || (fromAudit ? 'Offfline Partner Campaign' : 'Offfline Campaign'),
    campaignId: String(scan.campaign_id || ''),
    brandName: scan.brand_name || '',
    location_name: scan.location_name || '',
    scanDay: scannedAt ? getScanDay(scannedAt) : '',
    deliveryTime: scannedAt
      ? new Date(scannedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })
      : '',
    status: 'VERIFIED',
  };
}

const SCAN_HISTORY_LIMIT = 1000;

const DistributorScanCardItem = React.memo(({
  scan,
}: {
  scan: ScanRecord;
}) => {
  const isDuplicate = scan.status === 'DUPLICATE' || scan.status === 'ALREADY_SCANNED' || scan.status === 'RESCAN';

  return (
    <View style={styles.scanCard}>
      <View style={styles.scanCardLeft}>
        <View style={styles.scanCardTextWrap}>
          <Text style={styles.scanCanId}>{scan.can_id}</Text>
          <Text style={styles.scanCampaignSub} numberOfLines={1}>
            {cleanLocationDisplay(scan.location_name)
              ? `${scan.campaign_title} • ${cleanLocationDisplay(scan.location_name)}`
              : scan.campaign_title}
          </Text>
        </View>
      </View>
      <View style={styles.scanCardRight}>
        {isDuplicate ? (
          <View style={styles.scanStatusRow}>
            <AlertCircle size={14} color="#D97706" strokeWidth={2.2} />
            <Text style={styles.scanDuplicateText}>Already Scanned</Text>
          </View>
        ) : (
          <View style={styles.scanStatusRow}>
            <CheckCircle2 size={14} color="#10B981" strokeWidth={2.2} />
            <Text style={styles.scanVerifiedText}>Verified</Text>
          </View>
        )}
        <Text style={styles.scanTime}>{scan.deliveryTime}</Text>
      </View>
    </View>
  );
});

const DistributorSettlementCardItem = React.memo(({
  record,
  isExpanded,
  onToggle,
}: {
  record: SettlementRecord;
  isExpanded: boolean;
  onToggle: (id: string) => void;
}) => {
  const displayTitle = formatCampaignTitle(record.campaignTitle);

  return (
    <View style={[styles.settlementCardContainer, isExpanded && styles.settlementCardContainerExpanded]}>
      <NativePressable
        style={styles.settlementCard}
        onPress={() => onToggle(record.id)}
        hapticType="selection"
        scaleActive={0.99}
      >
        <View style={styles.settlementCardMiddle}>
          <Text style={styles.settlementCardTitle} numberOfLines={1}>
            {displayTitle}
          </Text>
          <Text style={styles.settlementCardSub} numberOfLines={1}>
            {record.brandName || ''} • {cleanLocationDisplay(record.locationTitle || '')}
          </Text>
        </View>

        <View style={styles.settlementCardRight}>
          <View style={styles.settlementAmountChevronRow}>
            <Text style={styles.settlementCardAmount}>{formatSettlementAmount(record.netAmount)}</Text>
            <ChevronDown
              size={14}
              color={isExpanded ? '#0F172A' : '#94A3B8'}
              style={{ transform: [{ rotate: isExpanded ? '180deg' : '0deg' }] }}
            />
          </View>
        </View>
      </NativePressable>

      {isExpanded && (
        <View style={styles.settlementDateTime}>
          <View style={styles.settlementSpecCol}>
            <Text style={styles.settlementSpecLabel}>Date</Text>
            <Text style={styles.settlementSpecVal}>{record.paidDate ?? record.deliveryDate}</Text>
          </View>
          <View style={styles.settlementSpecCol}>
            <Text style={styles.settlementSpecLabel}>Time</Text>
            <Text style={styles.settlementSpecVal}>{record.deliveryTime || '—'}</Text>
          </View>
        </View>
      )}
    </View>
  );
});

interface DateSettlementGroup {
  date: string;
  totalIncome: number | null;
  count: number;
  settlements: SettlementRecord[];
}

const groupSettlementsByDate = (records: SettlementRecord[]): DateSettlementGroup[] => {
  const groupsMap = new Map<string, { totalIncome: number | null; settlements: SettlementRecord[] }>();
  if (!Array.isArray(records)) return [];

  records.forEach((record) => {
    if (!record) return;
    const rawDate = (record.deliveryDate || '').trim();
    const existing = groupsMap.get(rawDate);
    if (!existing) {
      groupsMap.set(rawDate, { totalIncome: record.netAmount, settlements: [record] });
    } else {
      existing.totalIncome = existing.totalIncome === null || record.netAmount === null
        ? null
        : existing.totalIncome + record.netAmount;
      existing.settlements.push(record);
    }
  });

  const result: DateSettlementGroup[] = [];
  groupsMap.forEach((val, key) => {
    result.push({
      date: key,
      totalIncome: val.totalIncome,
      count: val.settlements.length,
      settlements: val.settlements,
    });
  });

  // Sort groups descending by date
  result.sort((a, b) => {
    const tA = new Date(a.date).getTime();
    const tB = new Date(b.date).getTime();
    return !isNaN(tA) && !isNaN(tB) ? tB - tA : 0;
  });

  return result;
};

const DistributorDateSettlementGroupCard = React.memo(({
  group,
  isExpanded,
  onToggle,
  expandedSettlementId,
  onToggleSettlement,
}: {
  group: DateSettlementGroup;
  isExpanded: boolean;
  onToggle: () => void;
  expandedSettlementId: string | null;
  onToggleSettlement: (id: string) => void;
}) => {
  return (
    <View style={[styles.dateGroupContainer, isExpanded && styles.dateGroupContainerExpanded]}>
      {/* Date Header: Collapsible Toggle */}
      <NativePressable
        style={[styles.dateGroupHeader, isExpanded && styles.dateGroupHeaderExpanded]}
        onPress={onToggle}
        hapticType="selection"
        scaleActive={0.99}
      >
        <View style={styles.dateGroupLeft}>
          <View style={[styles.dateGroupCalendarBadge, isExpanded && styles.dateGroupCalendarBadgeExpanded]}>
            <Calendar size={14} color={isExpanded ? '#0D9488' : '#64748B'} strokeWidth={2} />
          </View>
          <View style={styles.dateGroupTitlesCol}>
            <Text style={styles.dateGroupDateTitle}>{group.date}</Text>
            <Text style={styles.dateGroupSubText}>
              {group.count} {group.count === 1 ? 'settlement' : 'settlements'}
            </Text>
          </View>
        </View>

        <View style={styles.dateGroupRight}>
          <Text style={styles.dateGroupRightIncomeVal}>{formatSettlementAmount(group.totalIncome)}</Text>
          <View style={[styles.dateGroupChevronCircle, isExpanded && styles.dateGroupChevronCircleExpanded]}>
            <ChevronDown
              size={13}
              color={isExpanded ? '#0D9488' : '#94A3B8'}
              style={{ transform: [{ rotate: isExpanded ? '180deg' : '0deg' }] }}
            />
          </View>
        </View>
      </NativePressable>

      {/* Dropdown Items List */}
      {isExpanded && (
        <View style={styles.dateGroupItemsContainer}>
          {group.settlements.map((record) => (
            <DistributorSettlementCardItem
              key={record.id}
              record={record}
              isExpanded={expandedSettlementId === record.id}
              onToggle={onToggleSettlement}
            />
          ))}
        </View>
      )}
    </View>
  );
});

export function DistributorDashboardScreen({ navigation }: any) {
  const { user, signOut, refreshProfile } = useAuth();
  // Scanning is offered only when the backend lists POST /scans for this role (bootstrap.route_access).
  const canScan = useAccess().route('POST /scans');
  const { getScanFix, requestPermission } = useLocation();
  const currentUser = user;
  // Codes whose scan request is running. Different cans verify in parallel (rapid scanning);
  // only a second request for the SAME can is refused while the first is in flight.
  const inFlightScanCodesRef = useRef<Set<string>>(new Set());
  const scannedQrSetRef = useRef<Set<string>>(new Set());

  const [activeTab, setActiveTab] = useState<DistributorTab>('scan-reports');
  const reportScroll = useRef<ScrollView>(null);
  const { fontScale, width: windowWidth } = useWindowDimensions();
  const stackMetrics = fontScale > 1.35 || windowWidth < 335;

  const selectTab = (tab: DistributorTab) => {
    Keyboard.dismiss();
    if (tab !== activeTab) {
      setActiveTab(tab);
      reportScroll.current?.scrollTo({ y: 0, animated: false });
    }
  };

  // Search with Debounce
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 150);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const [selectedScanDay, setSelectedScanDay] = useState<string | null>(null);
  const [showScanCalendar, setShowScanCalendar] = useState(false);
  const [scanHistory, setScanHistory] = useState<ScanRecord[] | null>(null);
  const [scanHistoryError, setScanHistoryError] = useState(false);
  const [scanHistoryRetry, setScanHistoryRetry] = useState(0);
  const [brandsByCampaign, setBrandsByCampaign] = useState<Record<string, string>>({});
  const todayScanDay = getScanDay();
  const reportScanDay = selectedScanDay ?? todayScanDay;
  const isHistoricalScanDay = reportScanDay < todayScanDay;

  const [settlementFilter, setSettlementFilter] = useState<'ALL' | 'SETTLED'>('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toastData, setToastData] = useState<ToastData | string | null>(null);

  // Data
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [ledgerRecords, setLedgerRecords] = useState<SettlementRecord[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [distributorRate, setDistributorRate] = useState<number | null>(CONFIG.DISTRIBUTOR_RATE_PER_CAN);

  useEffect(() => {
    return subscribeConfigChanges((cfg) => {
      setDistributorRate(cfg.DISTRIBUTOR_RATE_PER_CAN);
    });
  }, []);

  // Lazy Loading / Pagination (10 items per page with infinite scroll)
  const PAGE_SIZE = 10;
  const [scansLimit, setScansLimit] = useState(PAGE_SIZE);
  const [settlementsLimit, setSettlementsLimit] = useState(PAGE_SIZE);

  // Modals
  const [showQrModal, setShowQrModal] = useState(false);
  // Mirrors showQrModal for async scan handlers (late results after exit are not surfaced).
  const scannerOpenRef = useRef(false);
  scannerOpenRef.current = showQrModal;
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [expandedSettlementId, setExpandedSettlementId] = useState<string | null>(null);

  useEffect(() => {
    if (!showUserMenu) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setShowUserMenu(false);
      return true;
    });
    return () => subscription.remove();
  }, [showUserMenu]);

  // Profile Form States
  const [profileOrgName, setProfileOrgName] = useState(
    currentUser?.companyName || currentUser?.fullName || ''
  );
  const [profileEmail, setProfileEmail] = useState(currentUser?.email || '');
  const [profilePhone, setProfilePhone] = useState(currentUser?.phone || '');
  const [profileBankName, setProfileBankName] = useState(currentUser?.distributor_profile?.bank_name || '');
  const [profileAccountNo, setProfileAccountNo] = useState(currentUser?.distributor_profile?.account_no || '');
  const [profileIfsc, setProfileIfsc] = useState(currentUser?.distributor_profile?.ifsc_code || '');
  const [profileDeliveryCapacity, setProfileDeliveryCapacity] = useState(currentUser?.distributor_profile?.delivery_capacity || '');
  const [profileAddress, setProfileAddress] = useState(currentUser?.distributor_profile?.warehouse_address || currentUser?.address || '');

  // Password Form States
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // Scanner session count (single source of truth)
  const [scannerCount, setScannerCount] = useState(0);
  const [scannedQrUrls, setScannedQrUrls] = useState<Set<string>>(new Set());
  const scannedQrUrlsRef = useRef<Set<string>>(new Set());

  const triggerToast = useCallback((
    msg: string | ToastData,
    subtitle?: string,
    options?: { highlight?: string; isCelebration?: boolean; tone?: ToastTone }
  ) => {
    if (typeof msg === 'string') {
      setToastData({
        title: msg,
        subtitle,
        highlight: options?.highlight,
        tone: options?.tone,
        isCelebration: options?.isCelebration ?? (msg.includes('recorded') || msg.includes('+')),
      });
    } else {
      setToastData(msg);
    }
  }, []);

  const handleToggleSettlement = useCallback((id: string) => {
    setExpandedSettlementId((prev) => (prev === id ? null : id));
  }, []);

  // Date group collapsible states
  const [expandedDateGroups, setExpandedDateGroups] = useState<Record<string, boolean>>({});

  const handleToggleDateGroup = useCallback((dateKey: string, defaultExpanded: boolean) => {
    ReactNativeHapticFeedback.trigger('selection', { enableVibrateFallback: true });
    setExpandedDateGroups((prev) => {
      const current = prev[dateKey] !== undefined ? prev[dateKey] : defaultExpanded;
      return { ...prev, [dateKey]: !current };
    });
  }, []);

  // ── Load Real Production Data for Distributor with 0ms Cache & SWR ──
  const loadProductionData = useCallback(async (forceRefresh = false) => {
    try {
      let primaryError: unknown = null;
      // First render uses what /bootstrap already delivered; the API is only called for a manual refresh
      // or for anything the bootstrap did not carry. The signed-in profile is already in AuthContext.
      const seeded = (key: string, wrap: (value: any) => any) => {
        const value = forceRefresh ? undefined : getBootstrapDashboardKey(key);
        return value === undefined ? null : Promise.resolve(wrap(value));
      };
      const [distRes, publicRes, settRes] = await Promise.all([
        // Today's deliveries (whole day) — the scan log stays complete after the app is reopened.
        (seeded('today_scans', (scans) => ({ data: { scans } })) ?? scansApi.list({ today_only: true }, forceRefresh)).catch((err: unknown) => {
          primaryError = err;
          return null;
        }),
        scansApi.list({ limit: 50 }, forceRefresh).catch(() => null),
        (seeded('settlements', (settlements) => ({ data: { settlements } })) ?? settlementsApi.list(undefined, forceRefresh)).catch((err: unknown) => {
          primaryError = primaryError || err;
          return null;
        }),
      ]);

      if (primaryError && !distRes && !settRes) {
        setLoadError(normalizeApiError(primaryError).message);
      } else {
        setLoadError(null);
      }

      const u = user;
      if (u) {
        if (u.companyName || u.fullName) setProfileOrgName(u.companyName || u.fullName);
        if (u.email) setProfileEmail(u.email);
        if (u.phone) setProfilePhone(u.phone);
      }

      const backendScans = distRes?.data?.scans || [];
      const auditScans = publicRes?.data?.scans || [];
      const auditCampaigns = publicRes?.data?.campaigns;
      if (Array.isArray(auditCampaigns)) {
        setBrandsByCampaign(Object.fromEntries(auditCampaigns.map((campaign) => [
          String(campaign._id || ''), String(campaign.brand_name || ''),
        ])));
      }

      const mappedScans: ScanRecord[] = [];
      const seenCanIds = new Set<string>();

      if (Array.isArray(backendScans)) {
        backendScans.forEach((scan, index) => {
          const record = mapDistributorScan(scan, index);
          seenCanIds.add(record.can_id);
          mappedScans.push(record);
        });
      }

      // The capped audit feed is only a fallback for today's distributor log.
      if (!distRes?.data?.success && Array.isArray(auditScans) && auditScans.length > 0) {
        const today = getScanDay();
        auditScans.forEach((scan, index) => {
          const record = mapDistributorScan(scan, index, true);
          if (record.scanDay === today && !seenCanIds.has(record.can_id)) {
            seenCanIds.add(record.can_id);
            mappedScans.push(record);
          }
        });
      }

      setScans(mappedScans);
      const initialScannedUrls = new Set<string>();
      mappedScans.forEach((m) => {
        const canonical = extractCleanQrId(m.can_id);
        if (canonical) initialScannedUrls.add(canonical);
      });
      setScannedQrUrls(initialScannedUrls);
      scannedQrUrlsRef.current = initialScannedUrls;

      const settlements = settRes?.data?.settlements ?? settRes?.data;
      if (Array.isArray(settlements)) {
        setLedgerRecords(readDistributorSettlements(settlements));
      }
    } catch (e) {
      console.warn('Failed to load distributor data:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadProductionData();
    return subscribeRealtime(['scans', 'settlements', 'campaigns', 'dashboard', 'pricing'], () => {
      loadProductionData(true);
    });
  }, [loadProductionData]);

  useEffect(() => {
    if (!isHistoricalScanDay) return;

    let active = true;
    scansApi.list(undefined, true)
      .then(({ data }) => {
        if (!data?.success || !Array.isArray(data.scans)) throw new Error('Scan history unavailable');
        if (active) setScanHistory(data.scans.map((scan: any, index: number) => mapDistributorScan(scan, index)));
      })
      .catch(() => {
        if (active) setScanHistoryError(true);
      });

    return () => { active = false; };
  }, [isHistoricalScanDay, scanHistoryRetry]);

  // ── Real Camera & Vision Code Burst Scanner Handlers (Web Parity) ──
  const handleRealQrScanned = useCallback(
    async (scannedCode: string) => {
      const scanLockKey = extractCleanQrId(scannedCode) || String(scannedCode).trim();
      if (!scanLockKey || inFlightScanCodesRef.current.has(scanLockKey)) return;
      inFlightScanCodesRef.current.add(scanLockKey);
      // Error/duplicate toasts only while the scanner is open: a request that resolves after
      // the operator exited must not surface a stale popup (e.g. a false "No registered can").
      const scanToast: typeof triggerToast = (...args) => {
        if (scannerOpenRef.current) triggerToast(...args);
      };
      try {
        const cleanQr = extractCleanQrId(scannedCode);
        if (!cleanQr) return;
        const canonicalUrl = extractCleanQrId(scannedCode);

        // Single Source of Truth: Check if canonical QR URL was already scanned/delivered
        if (scannedQrUrlsRef.current.has(canonicalUrl)) {
          return {
            success: false,
            already_scanned: true,
            is_rescan: true,
            can_id: cleanQr,
          };
        }

        // Immediate Duplicate Check (Prevents double counting for the same physical QR)
        if (scannedQrSetRef.current.has(cleanQr)) {
          scanToast(`Already Scanned: QR (${cleanQr}) was already delivered!`, undefined, { tone: 'warning' });
          return { success: false, already_scanned: true, is_rescan: true, can_id: cleanQr };
        }
        // Live GPS cached by the scanner session (fresh ≤ 60 s, ≤ 200 m) — no new lock per can.
        // Falls back to a real GPS lock only when no usable cached fix exists.
        const snapshotLoc = await getScanFix();

        if (!snapshotLoc || typeof snapshotLoc.latitude !== 'number' || typeof snapshotLoc.longitude !== 'number') {
          scannedQrSetRef.current.delete(cleanQr);
          scanToast('GPS Required: Location permission or GPS lock is missing. Please enable location to record verified delivery.', undefined, { tone: 'warning' });
          return {
            success: false,
            code: 'GPS_LOCATION_REQUIRED',
            message: 'Real-time GPS location lock is required to verify physical delivery. Please ensure location permission and GPS are enabled.',
          };
        }

        if (typeof snapshotLoc.accuracy === 'number' && snapshotLoc.accuracy > 200) {
          scannedQrSetRef.current.delete(cleanQr);
          scanToast(`GPS Inaccurate (±${Math.round(snapshotLoc.accuracy)}m > 200m). High-accuracy satellite lock required.`, undefined, { tone: 'warning' });
          return {
            success: false,
            code: 'GPS_INSUFFICIENT_ACCURACY',
            message: `GPS accuracy is insufficient (±${Math.round(snapshotLoc.accuracy)}m > 200m). High-accuracy satellite lock required.`,
          };
        }

        scannedQrSetRef.current.add(cleanQr);

        const scanPayload: any = {
          qr_id: cleanQr,
          latitude: snapshotLoc.latitude,
          longitude: snapshotLoc.longitude,
          accuracy: snapshotLoc.accuracy,
        };

        const res = await scansApi.create(scanPayload);
        if (res.data?.success) {
          const isRescan = Boolean(res.data.is_rescan || res.data.already_scanned);
          if (isRescan) {
            scannedQrUrlsRef.current.add(canonicalUrl);
            setScannedQrUrls(new Set(scannedQrUrlsRef.current));
            return res.data;
          }

          // Record new unique QR URL into registry
          scannedQrUrlsRef.current.add(canonicalUrl);
          const updatedUrls = new Set(scannedQrUrlsRef.current);
          setScannedQrUrls(updatedUrls);

          const canId = res.data.can_id || (cleanQr.startsWith('CAN-') ? cleanQr : `CAN-${cleanQr.slice(-6).toUpperCase()}`);
          const scannedAt = Date.now();
          const formattedDeliveryTime = new Date(scannedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });

          const newScan: ScanRecord = {
            id: res.data.scan_id || `SCN_${Date.now()}_${Math.random()}`,
            can_id: canId,
            campaign_title: res.data.campaign_title || res.data.campaign?.title || '',
            campaignId: String(res.data.campaign_id || res.data.campaign?._id || ''),
            brandName: res.data.brand_name || res.data.campaign?.brand || '',
            location_name: res.data.location_name || '',
            scanDay: getScanDay(scannedAt),
            deliveryTime: formattedDeliveryTime,
            status: 'VERIFIED',
          };

          setScans((prev) => [newScan, ...prev]);
          setScannerCount(updatedUrls.size);

          return res.data;
        }
        return res.data;
      } catch (err: any) {
        const cleanQr = extractCleanQrId(scannedCode);
        const isWaterPlantRequired =
          err?.response?.data?.code === 'PLANT_SCAN_REQUIRED' ||
          err?.response?.data?.message?.toLowerCase?.()?.includes('plant scan') ||
          err?.response?.data?.error?.toLowerCase?.()?.includes('plant scan');

        if (isWaterPlantRequired) {
          if (cleanQr) scannedQrSetRef.current.delete(cleanQr);
          const plantMsg = err?.response?.data?.message || 'Plant scan pending — this QR has not been scanned by the Plant yet.';
          scanToast(`${plantMsg}`, undefined, { tone: 'warning' });
          return {
            success: false,
            plant_scan_required: true,
            code: 'PLANT_SCAN_REQUIRED',
            message: plantMsg,
          };
        }

        const isDup = isDuplicateScanError(err);

        const canonicalUrl = extractCleanQrId(scannedCode);
        if (isDup) {
          if (canonicalUrl) {
            scannedQrUrlsRef.current.add(canonicalUrl);
            setScannedQrUrls(new Set(scannedQrUrlsRef.current));
          }
          return { success: false, already_scanned: true, is_rescan: true, can_id: scannedCode, qr_url: canonicalUrl };
        }

        // Allow retry on non-duplicate errors
        if (cleanQr) scannedQrSetRef.current.delete(cleanQr);
        const errMsg = err?.response?.data?.message || err?.message || 'Delivery scan failed';
        const errCode = err?.response?.data?.code;
        // The scanner shows its own popup for a can from another distributor's zone.
        if (errCode !== 'DISTRIBUTOR_NOT_ASSIGNED') scanToast(`${errMsg}`, undefined, { tone: 'error' });
        return { success: false, message: errMsg, code: errCode };
      } finally {
        inFlightScanCodesRef.current.delete(scanLockKey);
      }
    },
    [getScanFix]
  );

  const handleCompleteScanSession = useCallback((totalScannedInSession: number) => {
    setShowQrModal(false);
    if (totalScannedInSession > 0) {
      setTimeout(() => {
        triggerToast(`Batch of ${totalScannedInSession.toLocaleString()} cans recorded & verified!`, undefined, { isCelebration: true });
      }, 400); // Wait for modal to fully close
    } else {
      setToastData(null);
    }
  }, [triggerToast]);

  // ── Handle Real QR Scan Submission on Production ──
  const handlePerformLiveScan = useCallback(() => {
    const generatedQrId = `WA-DST-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 8999 + 1000)}`;
    handleRealQrScanned(generatedQrId);
  }, [handleRealQrScanned]);

  // ── Handle Save Profile to Production Server ──
  const handleSaveProfile = async () => {
    try {
      await authApi.updateProfile({
        companyName: profileOrgName,
        fullName: profileOrgName,
        email: profileEmail,
        phone: profilePhone,
        bank_name: profileBankName,
        account_no: profileAccountNo,
        ifsc: profileIfsc,
        capacity: profileDeliveryCapacity,
        address: profileAddress,
      });
      await refreshProfile().catch(() => null);
      triggerToast('Distributor profile synced to production!');
      setShowProfileModal(false);
    } catch (e) {
      triggerToast('Failed to save profile');
    }
  };

  // ── Handle Change Password on Production ──
  const handleChangePassword = async () => {
    setPasswordError('');
    if (!oldPassword || !newPassword) return setPasswordError('All fields required');
    try {
      await authApi.changePassword({ current_password: oldPassword, new_password: newPassword });
      triggerToast('Password updated on production server!');
      setShowChangePasswordModal(false);
      setOldPassword('');
      setNewPassword('');
    } catch (err: any) {
      setPasswordError(err.response?.data?.message || 'Password update failed');
    }
  };

  const filteredRecords = useMemo(() => {
    const records = isHistoricalScanDay ? (scanHistory ?? []) : scans;
    const q = debouncedSearchQuery.toLowerCase().trim();
    return records.filter((scan) => {
      if ((isHistoricalScanDay || scan.scanDay) && scan.scanDay !== reportScanDay) return false;
      if (!q) return true;
      const brand = scan.brandName || brandsByCampaign[scan.campaignId] || '';
      return [scan.can_id, scan.campaign_title, brand, scan.location_name]
        .some((value) => String(value).toLowerCase().includes(q));
    });
  }, [scans, scanHistory, isHistoricalScanDay, reportScanDay, debouncedSearchQuery, brandsByCampaign]);

  const oldestHistoryDay = scanHistory?.[scanHistory.length - 1]?.scanDay;
  const historyMayBeIncomplete = isHistoricalScanDay
    && !!scanHistory && scanHistory.length >= SCAN_HISTORY_LIMIT
    && (!oldestHistoryDay || reportScanDay <= oldestHistoryDay);

  // Reset pagination on search or date change
  useEffect(() => {
    setScansLimit(PAGE_SIZE);
  }, [debouncedSearchQuery, reportScanDay]);

  // Lazy Loaded / Paginated Slices
  const displayedScans = useMemo(() => {
    return filteredRecords.slice(0, scansLimit);
  }, [filteredRecords, scansLimit]);

  const handleToggleSettledFilter = useCallback(() => {
    setSettlementFilter((prev) => (prev === 'SETTLED' ? 'ALL' : 'SETTLED'));
  }, []);

  const settledRecords = useMemo(
    () => ledgerRecords.filter((record) => record.settlementStatus === 'SETTLED'),
    [ledgerRecords]
  );
  const filteredLedgerRecords = settlementFilter === 'SETTLED' ? settledRecords : ledgerRecords;
  const settlementDateGroups = useMemo(
    () => groupSettlementsByDate(filteredLedgerRecords),
    [filteredLedgerRecords]
  );

  const settledCount = settledRecords.length;
  const totalSettledAmount = settledRecords.reduce<number | null>((total, record) => (
    total === null || record.netAmount === null ? null : total + record.netAmount
  ), 0);

  // Smooth Infinite Scroll Lazy Loading
  const handleScroll = useCallback(
    (event: any) => {
      const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
      const isCloseToBottom = layoutMeasurement.height + contentOffset.y >= contentSize.height - 150;
      if (isCloseToBottom) {
        if (activeTab === 'scan-reports') {
          setScansLimit((prev) => (prev < filteredRecords.length ? Math.min(prev + PAGE_SIZE, filteredRecords.length) : prev));
        } else if (activeTab === 'settlement-report') {
          setSettlementsLimit((prev) => (prev < ledgerRecords.length ? Math.min(prev + PAGE_SIZE, ledgerRecords.length) : prev));
        }
      }
    },
    [activeTab, filteredRecords.length, ledgerRecords.length]
  );

  const hasSearch = debouncedSearchQuery.trim().length > 0;
  const reportDate = formatScanDay(reportScanDay);
  const avatarName = currentUser?.companyName?.trim() || currentUser?.fullName?.trim();
  const avatarInitials = avatarName?.split(/\s+/).slice(0, 2).map((name) => Array.from(name)[0]).join('').toUpperCase() || 'DI';

  return (
    <SafeAreaView style={styles.safeContainer}>
      <StatusBar barStyle="dark-content" backgroundColor="#EEF4FF" />

      {/* ── 0. FLOATING APPLE CELEBRATION TOAST ── */}
      <AppleCelebrationToast
        data={toastData}
        onDismiss={() => setToastData(null)}
      />

      <View style={styles.header}>
        <View style={styles.headerLeftCol}>
          <OffflineBrandWordmark size="md" />
          <Text style={styles.headerCategoryLabel}>Distributor dashboard</Text>
        </View>
        <NativePressable
          accessibilityRole="button"
          accessibilityLabel="Distributor account menu"
          accessibilityState={{ expanded: showUserMenu }}
          style={styles.avatarRingWrap}
          onPress={() => setShowUserMenu(true)}
          haptic="selection"
          hitSlop={0}
        >
          <Text style={styles.avatarText} numberOfLines={1} adjustsFontSizeToFit>{avatarInitials}</Text>
          <ChevronDown size={13} color={COLORS.brandBlueDeep} />
        </NativePressable>
      </View>

      <ScrollView
        ref={reportScroll}
        style={styles.mainScroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadProductionData(true);
              if (activeTab === 'scan-reports' && isHistoricalScanDay) {
                setScanHistoryError(false);
                setScanHistoryRetry((value) => value + 1);
              }
            }}
          />
        }
      >
        {/* ── TAB 1: SCAN REPORTS (Persistent layout container for 0ms instant tab switching) ── */}
        <View style={{ display: activeTab === 'scan-reports' ? 'flex' : 'none' }}>
          <TabErrorBoundary tabName="Scan Reports">
            <DeliveryOverviewHero date={formatScanDay(todayScanDay)} />
            {loadError && (
              <View style={styles.loadError}>
                <InlineError message={loadError} onRetry={() => loadProductionData(true)} />
              </View>
            )}

            <View style={[styles.metricsGridRow, stackMetrics && styles.metricsStacked]}>
              <DeliveryMetric
                icon={<BottleBadgeIcon size={16} color={COLORS.brandBlueDeep} />}
                value={loadError && scans.length === 0 ? '—' : scans.length.toLocaleString('en-IN')}
                label="Delivered bottles"
                detail="Cans scanned"
                loading={loading}
                stacked={stackMetrics}
              />
              <DeliveryMetric
                icon={<RupeeBadgeIcon size={15} color={COLORS.brandBlueDeep} />}
                value={
                  loadError && scans.length === 0
                    ? '—'
                    : distributorRate !== null
                    ? `₹${(scans.length * distributorRate).toLocaleString('en-IN', { maximumFractionDigits: 1 })}`
                    : 'Unavailable'
                }
                label="Estimated commission"
                detail={distributorRate !== null ? `${formatSettlementAmount(distributorRate)} per can` : 'Rate unavailable'}
                loading={loading}
                stacked={stackMetrics}
              />
            </View>

            <View style={styles.reportHeading}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Scan report</Text>
              <Pressable
                style={styles.scanCalendarButton}
                onPress={() => {
                  Keyboard.dismiss();
                  setShowScanCalendar(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Choose scan date, ${reportDate}`}
              >
                <Calendar size={15} color={COLORS.brandBlueDeep} />
                <Text style={styles.scanDateLabel}>{reportDate}</Text>
                <ChevronDown size={13} color={COLORS.brandBlueDeep} />
              </Pressable>
            </View>

            <View style={styles.searchContainer}>
              <Search color={COLORS.slate600} size={18} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search scans…"
                accessibilityLabel="Search scans"
                placeholderTextColor={COLORS.slate500}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCorrect={false}
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <NativePressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear scan search"
                  onPress={() => {
                    setSearchQuery('');
                    setDebouncedSearchQuery('');
                  }}
                  style={styles.clearSearchBtn}
                  haptic="selection"
                  hitSlop={0}
                >
                  <X color={COLORS.slate600} size={18} />
                </NativePressable>
              )}
            </View>

            {historyMayBeIncomplete && (
              <Text style={styles.scanHistoryNotice}>Only the latest 1,000 scans are available. Results for this date may be incomplete.</Text>
            )}

            {/* Scans List (Memoized Cards) */}
            <View style={styles.scansList}>
              {isHistoricalScanDay && scanHistoryError ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyTitle}>Couldn’t load scan history</Text>
                  <NativePressable
                    style={styles.emptyActionBtn}
                    onPress={() => {
                      setScanHistoryError(false);
                      setScanHistoryRetry((value) => value + 1);
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={styles.emptyActionBtnText}>Try again</Text>
                  </NativePressable>
                </View>
              ) : (isHistoricalScanDay ? scanHistory === null : loading && scans.length === 0) ? (
                <View style={styles.scanRowsSurface}>
                  <ScanCardSkeleton />
                  <View style={styles.scanRowDivider}><ScanCardSkeleton /></View>
                  <View style={styles.scanRowDivider}><ScanCardSkeleton /></View>
                  <View style={styles.scanRowDivider}><ScanCardSkeleton /></View>
                </View>
              ) : filteredRecords.length === 0 ? (
                <View style={styles.emptyState}>
                  <ScanReportIllustration searching={hasSearch} />
                  <Text style={styles.emptyTitle} accessibilityLiveRegion="polite">
                    {hasSearch ? 'No matching scans' : isHistoricalScanDay ? 'No scans on this date' : 'No deliveries scanned yet'}
                  </Text>
                  {hasSearch && (
                    <Text style={styles.emptySubtitle}>Try a different can ID, campaign, brand, or location.</Text>
                  )}
                  {canScan && !isHistoricalScanDay && !hasSearch && (
                    <>
                      <Text style={styles.emptySubtitle}>Scan the QR code on a delivered bottle to add it to today’s report.</Text>
                      <NativePressable
                        accessibilityRole="button"
                        style={styles.emptyActionBtn}
                        onPress={() => setShowQrModal(true)}
                        haptic="impactLight"
                      >
                        <CameraIcon color={COLORS.white} size={16} />
                        <Text style={styles.emptyActionBtnText}>Scan bottle delivery</Text>
                      </NativePressable>
                    </>
                  )}
                </View>
              ) : (
                <>
                  <View style={styles.scanRowsSurface}>
                    {displayedScans.map((scan, index) => (
                      <View key={scan.id} style={index > 0 ? styles.scanRowDivider : undefined}>
                        <DistributorScanCardItem key={scan.id} scan={scan} />
                      </View>
                    ))}
                  </View>

                  {/* ── Pagination / Lazy Loading Footer ── */}
                  {filteredRecords.length > scansLimit && (
                    <View style={styles.paginationContainer}>
                      <NativePressable
                        style={styles.loadMoreBtn}
                        onPress={() => setScansLimit((prev) => Math.min(prev + PAGE_SIZE, filteredRecords.length))}
                        hapticType="selection"
                        scaleActive={0.95}
                      >
                        <Text style={styles.loadMoreBtnText}>
                          Load More (+{Math.min(PAGE_SIZE, filteredRecords.length - scansLimit)})
                        </Text>
                        <ChevronDown size={15} color="#0A1631" />
                      </NativePressable>
                    </View>
                  )}
                </>
              )}
            </View>
          </TabErrorBoundary>
        </View>

        {/* ── TAB 2: SETTLEMENT REPORT (Persistent layout container for 0ms instant tab switching) ── */}
        <View style={{ display: activeTab === 'settlement-report' ? 'flex' : 'none' }}>
          <TabErrorBoundary tabName="Distributor Settlements">
            <View style={styles.settlementSection}>
            <View style={styles.settlementTitleRow}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Settlements</Text>
              <NativePressable
                accessibilityRole="button"
                style={styles.exportPdfBtn}
                onPress={() => triggerToast('Exporting official PDF settlement statement...')}
                hapticType="impactLight"
                scaleActive={0.96}
              >
                <Download color="#FFFFFF" size={12} />
                <Text style={styles.exportPdfBtnText}>Export PDF</Text>
              </NativePressable>
            </View>

            {/* Settled summary */}
            <View style={styles.settlementSummaryCard}>
              <NativePressable
                accessibilityRole="button"
                accessibilityState={{ selected: settlementFilter === 'SETTLED' }}
                style={[
                  styles.settlementSummaryBtn,
                  settlementFilter === 'SETTLED' && styles.settlementSummaryBtnActiveSettled,
                ]}
                onPress={handleToggleSettledFilter}
                scaleActive={0.96}
                hapticType="impactLight"
              >
                {/* Header Row: Icon Squircle + Title + Chevron */}
                <View style={styles.settlementHeaderRow}>
                  <View style={[styles.settledIconSquircle, settlementFilter === 'SETTLED' && styles.settledIconSquircleActive]}>
                    <Check size={14} color={settlementFilter === 'SETTLED' ? '#047857' : '#059669'} strokeWidth={2.8} />
                  </View>
                  <View style={styles.settlementLabelWrap}>
                    <Text style={[styles.settlementTitleText, settlementFilter === 'SETTLED' && styles.settlementTitleTextActiveSettled]}>Settled</Text>
                    <ChevronRight size={13} color={settlementFilter === 'SETTLED' ? '#059669' : '#94A3B8'} strokeWidth={2.4} />
                  </View>
                </View>

                {/* Amount */}
                <Text style={styles.settlementAmountSettled} numberOfLines={1} adjustsFontSizeToFit>
                  {formatSettlementAmount(totalSettledAmount)}
                </Text>

                {/* Subtext */}
                <Text style={styles.settlementMetaText}>
                  {settledCount} {settledCount === 1 ? 'batch' : 'batches'} cleared
                </Text>

                {/* Bottom Pill Tag */}
                <View style={[styles.settledPill, settlementFilter === 'SETTLED' && styles.settledPillActive]}>
                  <Landmark size={11} color="#059669" strokeWidth={2.2} />
                  <Text style={styles.settledPillText} numberOfLines={1}>Disbursed to Bank Account</Text>
                </View>
              </NativePressable>
            </View>

            {/* Minimalist History Section Header */}
            <View style={styles.historySectionHeader}>
              <View style={styles.historySectionTitleRow}>
                <Text accessibilityRole="header" style={styles.historySectionTitle}>Payout history</Text>
                {settlementFilter !== 'ALL' && (
                  <NativePressable
                    style={styles.activeFilterChip}
                    onPress={() => setSettlementFilter('ALL')}
                    scaleActive={0.88}
                    hapticType="selection"
                  >
                    <Text style={styles.activeFilterChipText}>Settled only</Text>
                    <X size={10} color="#475569" strokeWidth={2.4} />
                  </NativePressable>
                )}
              </View>
              <Text style={styles.historySectionMeta}>
                {filteredLedgerRecords.length} {filteredLedgerRecords.length === 1 ? 'entry' : 'entries'}
              </Text>
            </View>

            {/* Settlement Cards: Date-Wise Groups */}
            <View style={styles.settlementList}>
              {loading && ledgerRecords.length === 0 ? (
                <>
                  <SettlementCardSkeleton />
                  <SettlementCardSkeleton />
                  <SettlementCardSkeleton />
                </>
              ) : ledgerRecords.length === 0 ? (
                <View style={styles.emptyState}>
                  <TrendingUp color="#94A3B8" size={32} />
                  <Text style={styles.emptyTitle}>No settlements recorded</Text>
                  <Text style={styles.emptySubtitle}>Dispatched delivery batches will generate financial settlements here.</Text>
                </View>
              ) : filteredLedgerRecords.length === 0 ? (
                <View style={styles.emptyState}>
                  <Clock color="#94A3B8" size={30} />
                  <Text style={styles.emptyTitle}>No settled batches</Text>
                  <Text style={styles.emptySubtitle}>No settled disbursements found for this period.</Text>
                </View>
              ) : (
                <>
                  {settlementDateGroups.map((group) => {
                    const isGroupExpanded =
                      expandedDateGroups[group.date] !== undefined
                        ? expandedDateGroups[group.date]
                        : true;

                    return (
                      <DistributorDateSettlementGroupCard
                        key={group.date}
                        group={group}
                        isExpanded={isGroupExpanded}
                        onToggle={() => handleToggleDateGroup(group.date, true)}
                        expandedSettlementId={expandedSettlementId}
                        onToggleSettlement={handleToggleSettlement}
                      />
                    );
                  })}

                  <View style={styles.allLoadedBadge}>
                    <Check size={13} color="#059669" />
                    <Text style={styles.allLoadedText}>Showing all {filteredLedgerRecords.length} {filteredLedgerRecords.length === 1 ? 'settlement' : 'settlements'} across {settlementDateGroups.length} {settlementDateGroups.length === 1 ? 'date' : 'dates'}</Text>
                  </View>
                </>
              )}
            </View>
            </View>
          </TabErrorBoundary>
        </View>
      </ScrollView>

      <View style={styles.dockWrap}>
        <DistributorDashboardDock
          activeTab={activeTab}
          onSelectTab={selectTab}
          onScan={canScan ? () => setShowQrModal(true) : undefined}
        />
      </View>

      {showScanCalendar && (
        <ScanDateCalendar
          selectedDay={reportScanDay}
          today={todayScanDay}
          onSelect={(day) => {
            if (day === todayScanDay) {
              setScanHistory(null);
              setScanHistoryError(false);
            }
            setSelectedScanDay(day === todayScanDay ? null : day);
            setShowScanCalendar(false);
          }}
          onClose={() => setShowScanCalendar(false)}
        />
      )}

      {/* ── MODAL 1: LAZY DASHBOARD QR SCANNER WITH LIVE PRODUCTION SYNC ── */}
      <DashboardQRScannerModal
        visible={showQrModal}
        onClose={() => {
          setShowQrModal(false);
          setToastData(null);
        }}
        onComplete={handleCompleteScanSession}
        onScan={handleRealQrScanned}
        onPerformLiveScan={handlePerformLiveScan}
        title="Live Scanner"
        activeCampaignTitle="All-Batch Can Verification"
        isWaterPlant={false}
      />

      {/* ── MODAL 2: EDIT DISTRIBUTOR PROFILE (Optimized Non-Scrollable Apple Layout) ── */}
      {showProfileModal && (
        <Modal
          visible={true}
          animationType="fade"
          transparent
          onRequestClose={() => setShowProfileModal(false)}
        >
          <View style={styles.centerModalOverlay}>
          <TouchableWithoutFeedback onPress={() => setShowProfileModal(false)}>
            <View style={StyleSheet.absoluteFillObject} />
          </TouchableWithoutFeedback>
          <View style={styles.profileModalCard}>
            {/* Header */}
            <View style={styles.profileModalHeader}>
              <View style={styles.profileModalHeaderLeft}>
                <View style={styles.modalIconSquircle}>
                  <Truck color="#0284C7" size={19} strokeWidth={2.2} />
                </View>
                <View style={styles.modalHeaderTitleCol}>
                  <Text style={styles.profileModalTitle}>Edit Distributor Profile</Text>
                  <Text style={styles.profileModalSubtitle}>Fleet operations & business specs</Text>
                </View>
              </View>
              <NativePressable
                onPress={() => setShowProfileModal(false)}
                style={styles.modalCloseCircle}
                hapticType="selection"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X color="#64748B" size={16} strokeWidth={2.4} />
              </NativePressable>
            </View>

            {/* Non-Scrollable Optimized Grid Form */}
            <View style={styles.profileFormContainer}>
              {/* Row 1 (Full Width): Organization Name */}
              <View style={styles.formFieldGroup}>
                <Text style={styles.inputLabel}>ORGANIZATION / HUB NAME</Text>
                <View style={styles.inputFieldContainer}>
                  <Building2 size={14} color="#0284C7" strokeWidth={2} />
                  <TextInput
                    style={styles.modalTextInput}
                    value={profileOrgName}
                    onChangeText={setProfileOrgName}
                    placeholder="Enter hub name"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
              </View>

              {/* Row 2 (2 Columns): Email & Phone */}
              <View style={styles.formRow2Col}>
                <View style={styles.formCol}>
                  <Text style={styles.inputLabel}>EMAIL ADDRESS</Text>
                  <View style={styles.inputFieldContainer}>
                    <Mail size={14} color="#0284C7" strokeWidth={2} />
                    <TextInput
                      style={styles.modalTextInput}
                      value={profileEmail}
                      onChangeText={setProfileEmail}
                      placeholder="Email"
                      placeholderTextColor="#94A3B8"
                      keyboardType="email-address"
                      autoCapitalize="none"
                    />
                  </View>
                </View>
                <View style={styles.formCol}>
                  <Text style={styles.inputLabel}>PHONE NUMBER</Text>
                  <View style={styles.inputFieldContainer}>
                    <Phone size={14} color="#0284C7" strokeWidth={2} />
                    <TextInput
                      style={styles.modalTextInput}
                      value={profilePhone}
                      onChangeText={setProfilePhone}
                      placeholder="Phone"
                      placeholderTextColor="#94A3B8"
                      keyboardType="phone-pad"
                    />
                  </View>
                </View>
              </View>

              {/* Row 3 (2 Columns): Bank Name & Daily Capacity */}
              <View style={styles.formRow2Col}>
                <View style={styles.formCol}>
                  <Text style={styles.inputLabel}>SETTLEMENT BANK</Text>
                  <View style={styles.inputFieldContainer}>
                    <CreditCard size={14} color="#0284C7" strokeWidth={2} />
                    <TextInput
                      style={styles.modalTextInput}
                      value={profileBankName}
                      onChangeText={setProfileBankName}
                      placeholder="Bank name"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                </View>
                <View style={styles.formCol}>
                  <Text style={styles.inputLabel}>DAILY CAPACITY</Text>
                  <View style={styles.inputFieldContainer}>
                    <Gauge size={14} color="#0284C7" strokeWidth={2} />
                    <TextInput
                      style={styles.modalTextInput}
                      value={profileDeliveryCapacity}
                      onChangeText={setProfileDeliveryCapacity}
                      placeholder="Enter daily capacity"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                </View>
              </View>

              {/* Row 5 (2 Columns): Account No & IFSC */}
              <View style={styles.formRow2Col}>
                <View style={styles.formCol}>
                  <Text style={styles.inputLabel}>ACCOUNT NUMBER</Text>
                  <View style={styles.inputFieldContainer}>
                    <CreditCard size={14} color="#0284C7" strokeWidth={2} />
                    <TextInput
                      style={[styles.modalTextInput, styles.monoInputText]}
                      value={profileAccountNo}
                      onChangeText={setProfileAccountNo}
                      placeholder="Account No"
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                    />
                  </View>
                </View>
                <View style={styles.formCol}>
                  <Text style={styles.inputLabel}>IFSC CODE</Text>
                  <View style={styles.inputFieldContainer}>
                    <Building2 size={14} color="#0284C7" strokeWidth={2} />
                    <TextInput
                      style={[styles.modalTextInput, styles.monoInputText]}
                      value={profileIfsc}
                      onChangeText={setProfileIfsc}
                      placeholder="IFSC"
                      placeholderTextColor="#94A3B8"
                      autoCapitalize="characters"
                    />
                  </View>
                </View>
              </View>

              {/* Primary Action CTA */}
              <NativePressable
                style={styles.saveProfileBtn}
                onPress={handleSaveProfile}
                hapticType="impactMedium"
                scaleActive={0.97}
              >
                <ShieldCheck color="#FFFFFF" size={17} strokeWidth={2.2} />
                <Text style={styles.saveProfileBtnText}>Save Profile Details</Text>
              </NativePressable>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {showUserMenu && (
        <View style={styles.userMenuDropdownOverlay} pointerEvents="box-none">
          <Pressable
            style={styles.userMenuBackdrop}
            onPress={() => setShowUserMenu(false)}
            accessibilityRole="button"
            accessibilityLabel="Close distributor account menu"
          />
          <View style={styles.userMenuCard} accessibilityViewIsModal onAccessibilityEscape={() => setShowUserMenu(false)}>
            <View style={styles.userMenuEmailBox}>
              <Text style={styles.userMenuName}>{profileOrgName}</Text>
              <Text style={styles.userMenuEmail}>{profileEmail}</Text>
            </View>

            <NativePressable
              accessibilityRole="button"
              style={styles.userMenuItem}
              onPress={() => {
                setShowUserMenu(false);
                setShowProfileModal(true);
              }}
              hapticType="selection"
              scaleActive={0.98}
            >
              <User color={COLORS.brandBlueDeep} size={17} />
              <Text style={styles.userMenuItemText}>Edit Profile</Text>
            </NativePressable>

            <NativePressable
              accessibilityRole="button"
              style={styles.userMenuItem}
              onPress={() => {
                setShowUserMenu(false);
                setShowChangePasswordModal(true);
              }}
              hapticType="selection"
              scaleActive={0.98}
            >
              <KeyRound color={COLORS.brandBlueDeep} size={17} />
              <Text style={styles.userMenuItemText}>Change Password</Text>
            </NativePressable>

            <View style={styles.menuDivider} />

            <NativePressable
              accessibilityRole="button"
              style={styles.userMenuItem}
              onPress={() => {
                setShowUserMenu(false);
                signOut();
              }}
              hapticType="impactMedium"
              scaleActive={0.98}
            >
              <LogOut color="#EF4444" size={17} />
              <Text style={[styles.userMenuItemText, { color: '#EF4444' }]}>Log Out</Text>
            </NativePressable>
          </View>
        </View>
      )}

      {/* ── MODAL 4: CHANGE PASSWORD (Apple Themed Redesign) ── */}
      {showChangePasswordModal && (
        <Modal
          visible={true}
          animationType="fade"
          transparent
          onRequestClose={() => setShowChangePasswordModal(false)}
        >
          <View style={styles.centerModalOverlay}>
          <TouchableWithoutFeedback onPress={() => setShowChangePasswordModal(false)}>
            <View style={StyleSheet.absoluteFillObject} />
          </TouchableWithoutFeedback>
          <View style={styles.profileModalCard}>
            <View style={styles.profileModalHeader}>
              <View style={styles.profileModalHeaderLeft}>
                <View style={styles.modalIconSquircle}>
                  <KeyRound color="#0284C7" size={20} strokeWidth={2.2} />
                </View>
                <View style={styles.modalHeaderTitleCol}>
                  <Text style={styles.profileModalTitle}>Change Password</Text>
                  <Text style={styles.profileModalSubtitle}>Secure your distributor account</Text>
                </View>
              </View>
              <NativePressable
                onPress={() => setShowChangePasswordModal(false)}
                style={styles.modalCloseCircle}
                hapticType="selection"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X color="#64748B" size={16} strokeWidth={2.4} />
              </NativePressable>
            </View>

            {passwordError ? (
              <View style={styles.modalErrorBanner}>
                <AlertCircle size={14} color="#EF4444" />
                <Text style={styles.errorText}>{passwordError}</Text>
              </View>
            ) : null}

            <View style={styles.formFieldGroup}>
              <Text style={styles.inputLabel}>CURRENT PASSWORD</Text>
              <View style={styles.inputFieldContainer}>
                <Lock size={16} color="#0284C7" strokeWidth={2} />
                <TextInput
                  style={styles.modalTextInput}
                  secureTextEntry
                  value={oldPassword}
                  onChangeText={setOldPassword}
                  placeholder="Enter current password"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>

            <View style={styles.formFieldGroup}>
              <Text style={styles.inputLabel}>NEW PASSWORD</Text>
              <View style={styles.inputFieldContainer}>
                <KeyRound size={16} color="#0284C7" strokeWidth={2} />
                <TextInput
                  style={styles.modalTextInput}
                  secureTextEntry
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="At least 6 characters"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>

            <NativePressable
              style={styles.saveProfileBtn}
              onPress={handleChangePassword}
              hapticType="impactMedium"
              scaleActive={0.97}
            >
              <KeyRound color="#FFFFFF" size={18} strokeWidth={2.2} />
              <Text style={styles.saveProfileBtnText}>Update Password</Text>
            </NativePressable>
          </View>
        </View>
        </Modal>
      )}

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    backgroundColor: '#EEF4FF',
  },
  toastContainer: {
    position: 'absolute',
    top: 50,
    alignSelf: 'center',
    zIndex: 9999,
    backgroundColor: '#111827',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
  },

  header: {
    width: '100%',
    maxWidth: 650,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 9,
  },
  headerLeftCol: {
    flex: 1,
    marginRight: 12,
    gap: 3,
  },
  headerCategoryLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.slate600,
  },
  avatarRingWrap: {
    minWidth: 58,
    minHeight: 44,
    paddingHorizontal: 10,
    flexDirection: 'row',
    gap: 4,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#CBDDFB',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 14,
    borderBottomLeftRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    maxWidth: 35,
    color: COLORS.brandBlueDeep,
    fontSize: 13,
    fontWeight: '800',
  },
  mainScroll: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    maxWidth: 650,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
  },
  dockWrap: {
    paddingHorizontal: 16,
    paddingTop: 5,
    paddingBottom: 8,
  },
  loadError: {
    marginTop: 10,
  },
  metricsGridRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 9,
    marginTop: 10,
    marginBottom: 16,
  },
  metricsStacked: {
    flexDirection: 'column',
  },
  metric: {
    gap: 3,
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 19,
    borderTopRightRadius: 5,
    borderBottomRightRadius: 19,
    borderBottomLeftRadius: 5,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#D6E2F5',
  },
  metricInline: {
    flex: 1,
  },
  metricIcon: {
    width: 27,
    height: 27,
    borderTopLeftRadius: 9,
    borderBottomRightRadius: 9,
    backgroundColor: COLORS.sky,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.slate700,
  },
  metricValue: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.brandNavy,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  metricDetail: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.slate600,
  },
  metricSkeleton: {
    width: 68,
    height: 21,
    marginVertical: 3,
  },
  reportHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 9,
    marginBottom: 6,
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.7,
    color: COLORS.brandNavy,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#D6E2F5',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 5,
    borderBottomRightRadius: 14,
    borderBottomLeftRadius: 5,
    paddingLeft: 12,
    paddingRight: 3,
    marginBottom: 9,
    minHeight: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.brandNavy,
    paddingVertical: 10,
    paddingHorizontal: 0,
  },
  clearSearchBtn: {
    width: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanCalendarButton: {
    minHeight: 44,
    paddingHorizontal: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scanDateLabel: {
    color: COLORS.brandBlueDeep,
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  scanHistoryNotice: {
    marginBottom: 8,
    color: COLORS.slate600,
    fontSize: 12,
  },

  // Scans List (Clean Divider Rows)
  scansList: {
    gap: 8,
  },
  scanRowsSurface: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 6,
    borderBottomRightRadius: 20,
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: '#CBDDFB',
    overflow: 'hidden',
  },
  scanRowDivider: {
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  scanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
  },
  scanCardLeft: {
    flex: 1,
    marginRight: 12,
  },
  scanCardTextWrap: {
    gap: 4,
  },
  scanCanId: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: -0.2,
  },
  scanCampaignSub: {
    fontSize: 12.5,
    fontWeight: '400',
    color: '#6B7280',
  },
  scanCardRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  scanStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  scanVerifiedText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#059669',
  },
  scanDuplicateText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#D97706',
  },
  scanTime: {
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '500',
  },

  emptyState: {
    padding: 15,
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 6,
    borderBottomRightRadius: 24,
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: '#CBDDFB',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.brandNavy,
    textAlign: 'center',
  },
  emptySubtitle: {
    maxWidth: 255,
    fontSize: 12,
    color: COLORS.slate600,
    textAlign: 'center',
  },
  emptyActionBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.brandBlueDeep,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 4,
    borderTopLeftRadius: 13,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 13,
    borderBottomLeftRadius: 4,
  },
  emptyActionBtnText: {
    flexShrink: 1,
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },
  settlementSection: {
    paddingTop: 4,
  },
  settlementTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 3,
  },
  exportPdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    backgroundColor: COLORS.brandBlueDeep,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderTopLeftRadius: 13,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 13,
    borderBottomLeftRadius: 4,
  },
  exportPdfBtnText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
  },
  // ── Settlement Summary Card ──
  settlementSummaryCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 6,
    borderBottomRightRadius: 24,
    borderBottomLeftRadius: 6,
    padding: 6,
    borderWidth: 1,
    borderColor: '#CBDDFB',
    marginTop: 8,
    marginBottom: 16,
  },
  settlementSummaryBtn: {
    flex: 1,
    padding: 10,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'transparent',
    justifyContent: 'space-between',
  },
  settlementSummaryBtnActiveSettled: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  settlementHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  settledIconSquircle: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  settlementLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  settlementTitleText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  settlementTitleTextActiveSettled: {
    color: '#064E3B',
  },
  settledIconSquircleActive: {
    backgroundColor: '#D1FAE5',
    borderColor: '#6EE7B7',
    transform: [{ scale: 1.05 }],
  },
  settlementAmountSettled: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.brandNavy,
    letterSpacing: -0.4,
    marginBottom: 2,
  },
  settlementMetaText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#64748B',
    marginBottom: 8,
  },
  settledPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  settledPillActive: {
    backgroundColor: '#D1FAE5',
  },
  settledPillText: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#059669',
  },

  // ── Settlement History Header ──
  historySectionHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginTop: 2,
  },
  historySectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  historySectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  activeFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  activeFilterChipText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#475569',
  },
  historySectionMeta: {
    fontSize: 11.5,
    fontWeight: '500',
    color: COLORS.slate600,
  },
  settlementList: {
    gap: 8,
  },
  settlementCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderWidth: 1.2,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
    marginBottom: 12,
  },
  settlementCardSkeleton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderWidth: 1.2,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
    marginBottom: 12,
  },
  settlementCardMiddle: {
    flex: 1,
    marginRight: 12,
    justifyContent: 'center',
  },
  settlementCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
    marginBottom: 2,
  },
  settlementCardSub: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#64748B',
  },
  settlementCardRight: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 3,
  },
  settlementCardAmount: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: -0.2,
  },
  appleSettleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    gap: 4.5,
  },
  appleSettleBadgeSettled: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
  },
  appleSettleBadgePending: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
  },
  settleDot: {
    width: 5.5,
    height: 5.5,
    borderRadius: 2.75,
  },
  settleDotSettled: {
    backgroundColor: '#10B981',
  },
  settleDotPending: {
    backgroundColor: '#F59E0B',
  },
  appleSettleBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  appleSettleBadgeTextSettled: {
    color: '#059669',
  },
  appleSettleBadgeTextPending: {
    color: '#D97706',
  },

  // ── Date-Wise Grouped Settlement Accordion Styles ──
  dateGroupContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 6,
    borderBottomRightRadius: 20,
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: '#CBDDFB',
    overflow: 'hidden',
    marginBottom: 12,
  },
  dateGroupContainerExpanded: {
    borderColor: '#B7CFFA',
  },
  dateGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    paddingVertical: 13,
    backgroundColor: '#FFFFFF',
  },
  dateGroupHeaderExpanded: {
    backgroundColor: COLORS.sky,
    borderBottomWidth: 1,
    borderBottomColor: '#CBDDFB',
  },
  dateGroupLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
    marginRight: 8,
  },
  dateGroupCalendarBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dateGroupCalendarBadgeExpanded: {
    backgroundColor: '#F0FDFA',
    borderColor: '#CCFBF1',
  },
  dateGroupTitlesCol: {
    flex: 1,
  },
  dateGroupDateTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  dateGroupSubText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
    marginTop: 2,
  },
  dateGroupSubIncomeHighlight: {
    fontWeight: '700',
    color: '#059669',
  },
  dateGroupRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateGroupRightIncomeWrap: {
    alignItems: 'flex-end',
  },
  dateGroupRightIncomeLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#059669',
    letterSpacing: 0.5,
  },
  dateGroupRightIncomeVal: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  dateGroupChevronCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateGroupChevronCircleExpanded: {
    backgroundColor: '#CCFBF1',
  },
  dateGroupItemsContainer: {
    backgroundColor: '#F8FAFC',
    padding: 10,
    gap: 8,
  },

  // ── Settlement Details ──
  settlementCardContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  settlementCardContainerExpanded: {
    borderColor: '#CBD5E1',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  settlementAmountChevronRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  settlementDateTime: {
    flexDirection: 'row',
    gap: 16,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  settlementSpecCol: {
    flex: 1,
  },
  settlementSpecLabel: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#94A3B8',
    letterSpacing: 0.5,
    marginBottom: 5,
    textTransform: 'uppercase',
  },
  settlementSpecVal: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 16,
  },

  // ── Statement Modal Styles ──
  statementSpecValueMono: {
    fontSize: 11,
    color: '#0F172A',
    fontWeight: '600',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  statementSecondaryActionBtn: {
    flex: 1,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statementSecondaryActionBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  settleBadgeTextGreen: {
    color: '#047857',
  },

  // Bottom Nav Bar
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 66,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 8,
  },
  navTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  navTabText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
    marginTop: 3,
  },
  navTabTextActiveIndigo: {
    color: '#0A1631',
    fontWeight: '800',
  },
  floatingCenterWrap: {
    width: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingQrBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#0A1631',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -28,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    shadowColor: '#0A1631',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 8,
  },

  // ── Floating Transparent Scanner Layout (Matching User Reference) ──
  scannerModalOverlay: {
    flex: 1,
    backgroundColor: '#000000',
    position: 'relative',
  },
  floatingHeaderSafeArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  floatingHeaderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: Platform.OS === 'android' ? 36 : 10,
    paddingBottom: 10,
  },
  floatingHeaderTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.65)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 6,
    letterSpacing: -0.3,
  },
  floatingHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  floatingCircleBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scannerBody: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  viewfinderFrame: {
    width: width * 0.74,
    height: width * 0.74,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerBracket: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderColor: '#4C8DFF',
  },
  cornerTopLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 5,
    borderLeftWidth: 5,
    borderTopLeftRadius: 20,
  },
  cornerTopRight: {
    top: 0,
    right: 0,
    borderTopWidth: 5,
    borderRightWidth: 5,
    borderTopRightRadius: 20,
  },
  cornerBottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 5,
    borderLeftWidth: 5,
    borderBottomLeftRadius: 20,
  },
  cornerBottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 5,
    borderRightWidth: 5,
    borderBottomRightRadius: 20,
  },
  laserLine: {
    position: 'absolute',
    top: 0,
    left: 8,
    right: 8,
    height: 2.5,
    backgroundColor: '#4C8DFF',
    shadowColor: '#4C8DFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 8,
    elevation: 6,
  },
  standbyContent: {
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  cameraIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(15, 35, 29, 0.8)',
    borderWidth: 1,
    borderColor: '#056B4A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  standbyTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  standbySub: {
    color: '#CBD5E1',
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 14,
    lineHeight: 16,
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  retryCameraBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0A1631',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryCameraBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  floatingBottomSafeArea: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  floatingBottomContainer: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 28,
    gap: 12,
  },
  floatingInstructionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  floatingInstructionText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 6,
  },
  floatingScannedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  floatingPulseDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#4C8DFF',
    shadowColor: '#4C8DFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 4,
  },
  floatingScannedText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 6,
  },
  floatingScannedBold: {
    color: '#FFFFFF',
    fontWeight: '800',
  },

  // ── Apple Themed Profile & Action Modals ──
  centerModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.60)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  profileModalCard: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 16,
    borderWidth: 1.5,
    borderColor: '#F1F5F9',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
    elevation: 18,
  },
  profileModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 12,
    marginBottom: 12,
  },
  profileModalHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  modalIconSquircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeaderTitleCol: {
    flex: 1,
  },
  profileModalTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  profileModalSubtitle: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 1,
  },
  modalCloseCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  profileFormContainer: {
    width: '100%',
  },
  formRow2Col: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  formCol: {
    flex: 1,
  },
  formFieldGroup: {
    marginBottom: 8,
  },
  inputLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 3,
    textTransform: 'uppercase',
  },
  inputFieldContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.2,
    borderColor: '#E2E8F0',
    borderRadius: 11,
    paddingHorizontal: 10,
    height: 38,
  },
  modalTextInput: {
    flex: 1,
    height: '100%',
    paddingLeft: 6,
    paddingVertical: 0,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  monoInputText: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    letterSpacing: 0.3,
  },
  saveProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#0284C7',
    height: 44,
    borderRadius: 13,
    marginTop: 6,
    shadowColor: '#0284C7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  saveProfileBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  modalErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginBottom: 14,
  },

  // User Menu Dropdown (Anchored Directly Below Top Bar)
  userMenuDropdownOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
  },
  userMenuBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(10, 22, 49, 0.18)',
  },
  userMenuCard: {
    position: 'absolute',
    top: 80,
    right: 16,
    width: 255,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 6,
    borderBottomRightRadius: 20,
    borderBottomLeftRadius: 6,
    padding: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 20,
    borderWidth: 1,
    borderColor: '#CBDDFB',
  },
  userMenuEmailBox: {
    padding: 12,
    backgroundColor: COLORS.sky,
    borderRadius: 14,
    marginBottom: 6,
  },
  userMenuName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.1,
  },
  userMenuEmail: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  userMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    minHeight: 44,
  },
  userMenuItemText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#334155',
  },
  menuDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 4,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 12,
    marginBottom: 8,
  },
  activeOverlayControls: {
    position: 'absolute',
    bottom: 20,
    alignSelf: 'center',
    zIndex: 10,
  },

  // ── Pagination & Lazy Loading ──
  paginationContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 12,
    paddingBottom: 4,
    gap: 4,
  },
  loadMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F7F9FC',
    borderWidth: 1,
    borderColor: '#E6D7C3',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    shadowColor: '#0A1631',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  loadMoreBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0A1631',
  },
  allLoadedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  allLoadedText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },

  // ── Apple Popped-Out Sheet (No Dark Background) ──
  bottomSheetOverlay: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'flex-end',
    paddingHorizontal: 14,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  bottomSheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.12)',
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  sheetHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  sheetHeaderIconSquircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetHeaderTitleWrap: {
    flex: 1,
    marginLeft: 12,
  },
  sheetHeaderTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  sheetHeaderSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
    gap: 8,
  },
  sheetHeaderBrandText: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '500',
    flexShrink: 1,
  },

  // Delivery Banner in Sheet
  sheetDeliveryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#DCFCE7',
    borderRadius: 16,
    padding: 12,
    marginBottom: 14,
    gap: 10,
  },
  sheetDeliveryBannerWarning: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  sheetDeliveryIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetDeliveryIconCircleWarning: {
    backgroundColor: '#FDE68A',
  },
  sheetDeliveryBannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#15803D',
  },
  sheetDeliveryBannerTitleWarning: {
    color: '#B45309',
  },
  sheetDeliveryBannerSub: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#16A34A',
    marginTop: 1,
  },
  sheetDeliveryBannerSubWarning: {
    color: '#D97706',
  },

  // Apple Inset Grouped Specs List
  sheetSpecsGroupCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    overflow: 'hidden',
  },
  sheetSpecRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
    justifyContent: 'space-between',
  },
  sheetSpecIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  sheetSpecLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    flex: 1,
  },
  sheetSpecSubLabel: {
    fontSize: 10.5,
    color: '#94A3B8',
    fontWeight: '500',
    marginTop: 1,
  },
  sheetSpecValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'right',
    maxWidth: '50%',
  },
  sheetSpecCommissionValue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#059669',
    textAlign: 'right',
  },
  sheetSpecDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginLeft: 56,
  },

  // Done Button
  sheetDoneBtn: {
    backgroundColor: '#0A1631',
    borderRadius: 20,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    shadowColor: '#0A1631',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  sheetDoneBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
});
