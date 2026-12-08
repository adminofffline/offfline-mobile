import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  SafeAreaView,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import {
  Package,
  Factory,
  Printer,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import { useAuth } from '../../context/AuthContext';
import { profileApi } from '../../api/profile';
import { getBootstrapDashboardKey } from '../../store/bootstrapStore';
import { campaignsApi } from '../../api/campaigns';
import { waterPlantApi } from '../../api/waterPlant';
import apiCache from '../../api/cache';
import { WaterPlantBatchItem } from '../../types';
import { COLORS, SPACING, RADIUS, TYPOGRAPHY, SHADOWS } from '../../constants/theme';
import { StatusBadge } from '../../components/StatusBadge';
import { Header } from '../../components/Header';
import { UserMenuModal } from '../../components/UserMenuModal';
import { WaterPlantProfileModal } from './WaterPlantProfileModal';
import { NativePressable } from '../../components/common/NativePressable';
import { ScreenSkeleton } from '../../components/common/SkeletonLoader';
import { ErrorState, InlineError, EmptyState } from '../../components/common/DataStates';
import { normalizeApiError } from '../../utils/apiError';

export const WaterPlantBatchesScreen: React.FC = () => {
  const { user } = useAuth();
  
  // Instant 0ms hydration from cache
  const cachedBatchesEntry = apiCache.get<any>('campaigns');
  const cachedBatches = cachedBatchesEntry?.data?.campaigns || [];

  const [batches, setBatches] = useState<WaterPlantBatchItem[]>(cachedBatches);
  const [loading, setLoading] = useState(!cachedBatchesEntry);
  const [error, setError] = useState<string | null>(null);
  const [savingCapacity, setSavingCapacity] = useState(false);
  const [capacityMessage, setCapacityMessage] = useState<string | null>(null);
  const [capacityError, setCapacityError] = useState<string | null>(null);

  const [minCapacity, setMinCapacity] = useState('');
  const [maxCapacity, setMaxCapacity] = useState('');
  const [hasInhousePrinter, setHasInhousePrinter] = useState(false);

  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

  const loadData = useCallback(async (forceRefresh = false) => {
    if (batches.length === 0 || forceRefresh) {
      setLoading(true);
    }
    setError(null);
    try {
      // Profile and campaigns come from /bootstrap on first render; API calls are for refresh only.
      const seededProfile = forceRefresh ? undefined : getBootstrapDashboardKey<any>('profile');
      const profRes = seededProfile
        ? { data: { profile: seededProfile } }
        : await profileApi.get(user?._id, forceRefresh).catch(() => null);
      const p = (profRes as any)?.data?.profile?.plant_profile || (profRes as any)?.data?.profile;
      if (p && (p.min_capacity != null || p.max_capacity != null || p.has_inhouse_printer != null)) {
        if (p.min_capacity != null) setMinCapacity(String(p.min_capacity));
        if (p.max_capacity != null) setMaxCapacity(String(p.max_capacity));
        setHasInhousePrinter(Boolean(p.has_inhouse_printer));
      }

      const seededCampaigns = forceRefresh ? undefined : getBootstrapDashboardKey<any[]>('campaigns');
      const list = Array.isArray(seededCampaigns) ? seededCampaigns : (await campaignsApi.list(forceRefresh))?.data?.campaigns || [];
      setBatches(list);
    } catch (e) {
      const norm = normalizeApiError(e);
      setError(norm.message);
    } finally {
      setLoading(false);
    }
  }, [user?._id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveCapacity = async () => {
    const minVal = parseInt(minCapacity, 10);
    const maxVal = parseInt(maxCapacity, 10);
    if (!Number.isFinite(minVal) || !Number.isFinite(maxVal) || maxVal <= 0) {
      setCapacityMessage('Please enter valid capacity values');
      return;
    }
    setSavingCapacity(true);
    setCapacityMessage(null);
    setCapacityError(null);
    try {
      await waterPlantApi.saveCapacity({
        min_capacity: minVal,
        max_capacity: maxVal,
        has_inhouse_printer: hasInhousePrinter,
        city: user?.city || undefined,
      });
      try {
        ReactNativeHapticFeedback.trigger('notificationSuccess', { enableVibrateFallback: true });
      } catch (e) {}
      setCapacityMessage('Water Plant capacity & labeling capability updated!');
    } catch (err: any) {
      const norm = normalizeApiError(err);
      setCapacityError(norm.message);
    } finally {
      setSavingCapacity(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        title="Plant Batch Inventory"
        subtitle="Capacity & Assigned Campaign Queue"
        onOpenUserMenu={() => setShowUserMenu(true)}
      />

      {loading && batches.length === 0 && !error ? (
        <ScreenSkeleton count={4} />
      ) : error && batches.length === 0 ? (
        <View style={{ padding: SPACING.lg, flex: 1, justifyContent: 'center' }}>
          <ErrorState
            title="Could Not Load Plant Batches"
            message={error}
            onRetry={() => loadData(true)}
          />
        </View>
      ) : (
      <FlatList
        data={batches}
        keyExtractor={(item, index) => item._id || item.id || `batch_${index}`}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => loadData(true)} />}
        contentContainerStyle={styles.scrollContent}
        ListHeaderComponent={
          <View style={styles.headerSection}>
            {error && (
              <InlineError message={error} onRetry={() => loadData(true)} />
            )}
            {capacityError && (
              <InlineError message={capacityError} onRetry={handleSaveCapacity} />
            )}
            {capacityMessage && (
              <View style={styles.statusBanner}>
                <CheckCircle2 size={16} color={COLORS.success} />
                <Text style={styles.statusBannerText}>{capacityMessage}</Text>
              </View>
            )}

            {/* Capacity Card */}
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Factory size={18} color={COLORS.waterPlantAccent} />
                <Text style={styles.cardTitle}>Plant Capacity & Labeling Specs</Text>
              </View>

              <View style={styles.inputsRow}>
                <View style={styles.inputCol}>
                  <Text style={styles.inputLabel}>MIN CANS</Text>
                  <TextInput
                    style={styles.textInput}
                    keyboardType="numeric"
                    value={minCapacity}
                    onChangeText={setMinCapacity}
                  />
                </View>
                <View style={styles.inputCol}>
                  <Text style={styles.inputLabel}>MAX CANS</Text>
                  <TextInput
                    style={styles.textInput}
                    keyboardType="numeric"
                    value={maxCapacity}
                    onChangeText={setMaxCapacity}
                  />
                </View>
              </View>

              <NativePressable
                style={styles.checkboxRow}
                onPress={() => setHasInhousePrinter(!hasInhousePrinter)}
                haptic="selection"
                scaleActive={0.98}
              >
                <View style={[styles.checkbox, hasInhousePrinter && styles.checkboxActive]}>
                  {hasInhousePrinter && <CheckCircle2 size={12} color={COLORS.white} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.checkboxLabel}>Has In-House Label Printer</Text>
                  <Text style={styles.checkboxSub}>Applies shrink sleeves on plant site</Text>
                </View>
              </NativePressable>

              <NativePressable
                style={styles.saveBtn}
                onPress={handleSaveCapacity}
                disabled={savingCapacity}
                haptic="impactMedium"
                scaleActive={0.98}
              >
                {savingCapacity ? (
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <>
                    <Save size={14} color={COLORS.white} />
                    <Text style={styles.saveBtnText}>Update Capacity</Text>
                  </>
                )}
              </NativePressable>
            </View>

            <View style={styles.sectionDivider}>
              <Package size={16} color={COLORS.waterPlantAccent} />
              <Text style={styles.sectionDividerTitle}>Active Assigned Campaigns</Text>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.batchCard}>
            <View style={styles.batchLeft}>
              <Text style={styles.batchTitle} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={styles.batchSub}>
                ID: {item.id || item._id} &bull; Target: {(item.target_sticker_count || 0).toLocaleString()} Cans
              </Text>
            </View>
            <StatusBadge status={item.status} size="sm" />
          </View>
        )}
        ListEmptyComponent={
          <EmptyState
            title="No Assigned Campaigns"
            message="No bottling batches currently allocated to this plant facility."
            icon={<Package size={28} color={COLORS.slate400} />}
          />
        }
      />
      )}

      {showUserMenu && (
        <UserMenuModal
          visible={true}
          onClose={() => setShowUserMenu(false)}
          onOpenProfile={() => setShowProfileModal(true)}
        />
      )}

      {showProfileModal && (
        <WaterPlantProfileModal
          visible={true}
          onClose={() => setShowProfileModal(false)}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.slate50,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
    gap: SPACING.sm,
  },
  headerSection: {
    gap: SPACING.md,
    marginBottom: SPACING.sm,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    gap: SPACING.xs,
  },
  statusBannerText: {
    ...TYPOGRAPHY.xs,
    fontWeight: '700',
    color: COLORS.successText,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.md,
    ...SHADOWS.sm,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  cardTitle: {
    ...TYPOGRAPHY.base,
    fontWeight: '800',
    color: COLORS.slate900,
  },
  inputsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  inputCol: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.slate700,
    marginBottom: 4,
  },
  textInput: {
    backgroundColor: COLORS.slate50,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    ...TYPOGRAPHY.xs,
    color: COLORS.slate900,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.slate50,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: COLORS.slate400,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: COLORS.waterPlantAccent,
    borderColor: COLORS.waterPlantAccent,
  },
  checkboxLabel: {
    ...TYPOGRAPHY.xs,
    fontWeight: '800',
    color: COLORS.slate900,
  },
  checkboxSub: {
    fontSize: 10,
    color: COLORS.slate500,
  },
  saveBtn: {
    backgroundColor: COLORS.slate900,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  saveBtnText: {
    ...TYPOGRAPHY.xs,
    fontWeight: '800',
    color: COLORS.white,
  },
  sectionDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginTop: SPACING.xs,
  },
  sectionDividerTitle: {
    ...TYPOGRAPHY.xs,
    fontWeight: '800',
    color: COLORS.slate700,
    textTransform: 'uppercase',
  },
  batchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.sm,
  },
  batchLeft: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  batchTitle: {
    ...TYPOGRAPHY.xs,
    fontWeight: '800',
    color: COLORS.slate900,
  },
  batchSub: {
    fontSize: 10,
    color: COLORS.slate500,
    marginTop: 2,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xl,
  },
  emptyTitle: {
    ...TYPOGRAPHY.sm,
    fontWeight: '800',
    color: COLORS.slate700,
    marginTop: SPACING.sm,
  },
  emptyDesc: {
    ...TYPOGRAPHY.xs,
    color: COLORS.slate400,
    marginTop: 2,
  },
});

export default WaterPlantBatchesScreen;
