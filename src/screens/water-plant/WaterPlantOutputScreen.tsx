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
  Modal,
} from 'react-native';
import {
  Droplets,
  Plus,
  Trash2,
  CheckCircle2,
  Calendar,
  X,
  Layers,
  FileText,
} from 'lucide-react-native';
import { Alert } from 'react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import { getBootstrapDashboardKey } from '../../store/bootstrapStore';
import { waterPlantApi } from '../../api/waterPlant';
import apiCache from '../../api/cache';
import { WaterPlantDailyOutputEntry } from '../../types';
import { COLORS, SPACING, RADIUS, TYPOGRAPHY, SHADOWS } from '../../constants/theme';
import { Header } from '../../components/Header';
import { UserMenuModal } from '../../components/UserMenuModal';
import { WaterPlantProfileModal } from './WaterPlantProfileModal';
import { NativePressable } from '../../components/common/NativePressable';
import { ScreenSkeleton } from '../../components/common/SkeletonLoader';
import { ErrorState, InlineError, EmptyState, MetricState } from '../../components/common/DataStates';
import { normalizeApiError } from '../../utils/apiError';

export const WaterPlantOutputScreen: React.FC = () => {
  const cachedEntry = apiCache.get<any>('daily_output');
  const cachedEntries = cachedEntry?.data?.entries || [];

  const [entries, setEntries] = useState<WaterPlantDailyOutputEntry[]>(
    Array.isArray(cachedEntries) ? cachedEntries : []
  );
  const [loading, setLoading] = useState(!cachedEntry);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showLogModal, setShowLogModal] = useState(false);

  const [formDate, setFormDate] = useState(new Date().toISOString().split('T')[0]);
  const [formCansFilled, setFormCansFilled] = useState('');
  const [formStickersApplied, setFormStickersApplied] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

  const loadData = useCallback(async (forceRefresh = false) => {
    if (entries.length === 0 || forceRefresh) {
      setLoading(true);
    }
    setLoadError(null);
    try {
      const seeded = forceRefresh ? undefined : getBootstrapDashboardKey<any[]>('daily_outputs');
      const list = Array.isArray(seeded) ? seeded : (await waterPlantApi.getOutput(forceRefresh))?.data?.daily_outputs;
      if (Array.isArray(list)) {
        setEntries(list);
      }
    } catch (e) {
      const norm = normalizeApiError(e);
      setLoadError(norm.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddEntry = async () => {
    const cansFilled = parseInt(formCansFilled, 10);
    const stickersApplied = parseInt(formStickersApplied, 10);
    if (!Number.isFinite(cansFilled) || cansFilled < 0 || !Number.isFinite(stickersApplied) || stickersApplied < 0) {
      setSaveError('Please enter valid non-negative numbers for cans filled and sleeves applied.');
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      const res = await waterPlantApi.saveOutput({
        date: formDate,
        cans_filled: cansFilled,
        stickers_applied: stickersApplied,
        batch_notes: formNotes || null,
      });

      // The server returns the saved record; patch the list with it and only refetch if it did not.
      const savedEntry: WaterPlantDailyOutputEntry | undefined = res?.data?.output || res?.data?.entry;

      try {
        ReactNativeHapticFeedback.trigger('notificationSuccess', { enableVibrateFallback: true });
      } catch (e) {}

      if (savedEntry) setEntries((prev) => [savedEntry, ...prev]);
      else loadData(true);
      setFormCansFilled('');
      setFormStickersApplied('');
      setFormNotes('');
      setShowLogModal(false);
    } catch (e) {
      const norm = normalizeApiError(e);
      setSaveError(norm.message);
    } finally {
      setIsSaving(false);
    }
  };

  const totalCans = entries.reduce((s, e) => s + (e.cans_filled || 0), 0);
  const totalStickers = entries.reduce((s, e) => s + (e.stickers_applied || 0), 0);

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        title="Bottling Output Log"
        subtitle="Daily verified can filling & sleeve application"
        onOpenUserMenu={() => setShowUserMenu(true)}
      />

      {loading && entries.length === 0 && !loadError ? (
        <ScreenSkeleton count={4} />
      ) : loadError && entries.length === 0 ? (
        <View style={{ padding: SPACING.lg, flex: 1, justifyContent: 'center' }}>
          <ErrorState
            title="Could Not Load Output Logs"
            message={loadError}
            onRetry={() => loadData(true)}
          />
        </View>
      ) : (
      <FlatList
        data={entries}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => loadData(true)} />}
        contentContainerStyle={styles.scrollContent}
        ListHeaderComponent={
          <View style={styles.headerSection}>
            {loadError && (
              <InlineError message={loadError} onRetry={() => loadData(true)} />
            )}

            {/* Metric Summary Cards */}
            <View style={styles.metricsGrid}>
              <View style={[styles.metricCard, { borderLeftColor: COLORS.waterPlantAccent }]}>
                <Text style={styles.metricLabel}>TOTAL CANS FILLED</Text>
                <MetricState
                  loading={loading && entries.length === 0}
                  error={entries.length === 0 ? loadError : null}
                  value={loadError && entries.length === 0 ? null : totalCans.toLocaleString()}
                  valueStyle={[styles.metricValue, { color: COLORS.waterPlantAccent }]}
                />
                <Text style={styles.metricSub}>Bottled Output</Text>
              </View>

              <View style={[styles.metricCard, { borderLeftColor: COLORS.info }]}>
                <Text style={styles.metricLabel}>SLEEVES APPLIED</Text>
                <MetricState
                  loading={loading && entries.length === 0}
                  error={entries.length === 0 ? loadError : null}
                  value={loadError && entries.length === 0 ? null : totalStickers.toLocaleString()}
                  valueStyle={[styles.metricValue, { color: COLORS.info }]}
                />
                <Text style={styles.metricSub}>Roll Labels Placed</Text>
              </View>
            </View>

            {/* Action Bar */}
            <View style={styles.actionRow}>
              <Text style={styles.sectionTitle}>Shift Output Records</Text>
              <NativePressable
                style={styles.logBtn}
                onPress={() => {
                  setSaveError(null);
                  setShowLogModal(true);
                }}
                haptic="impactLight"
                scaleActive={0.96}
              >
                <Plus size={14} color={COLORS.white} />
                <Text style={styles.logBtnText}>Log Today's Output</Text>
              </NativePressable>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.logCard}>
            <View style={styles.logTopRow}>
              <View style={styles.dateRow}>
                <Calendar size={13} color={COLORS.slate400} />
                <Text style={styles.dateText}>{item.date}</Text>
              </View>
              <View style={styles.verifiedBadge}>
                <CheckCircle2 size={11} color={COLORS.success} />
                <Text style={styles.verifiedText}>Verified Log</Text>
              </View>
            </View>

            <View style={styles.logNumbersRow}>
              <View style={styles.numBox}>
                <Text style={styles.numLabel}>Cans Filled</Text>
                <Text style={[styles.numVal, { color: COLORS.waterPlantAccent }]}>
                  {(item.cans_filled || 0).toLocaleString()}
                </Text>
              </View>
              <View style={styles.numBox}>
                <Text style={styles.numLabel}>Sleeves Placed</Text>
                <Text style={[styles.numVal, { color: COLORS.info }]}>
                  {(item.stickers_applied || 0).toLocaleString()}
                </Text>
              </View>
            </View>

            {item.batch_notes && (
              <View style={styles.notesRow}>
                <FileText size={12} color={COLORS.slate500} />
                <Text style={styles.notesText} numberOfLines={2}>
                  {item.batch_notes}
                </Text>
              </View>
            )}
          </View>
        )}
        ListEmptyComponent={
          <EmptyState
            title="No Output Logs Yet"
            message="Tap 'Log Today's Output' to record daily verified can filling and sleeve counts."
            icon={<Droplets size={28} color={COLORS.slate400} />}
          />
        }
      />
      )}

      {/* Log Output Modal */}
      {showLogModal && (
        <Modal visible={true} transparent animationType="slide" onRequestClose={() => setShowLogModal(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={styles.modalTitleRow}>
                  <Droplets size={20} color={COLORS.waterPlantAccent} />
                  <Text style={styles.modalTitle}>Log Daily Bottling Output</Text>
                </View>
                <NativePressable
                  onPress={() => setShowLogModal(false)}
                  style={styles.closeBtn}
                  haptic="selection"
                  hitSlop={8}
                >
                  <X size={18} color={COLORS.slate400} />
                </NativePressable>
              </View>

              <View style={styles.formBody}>
                {saveError && (
                  <InlineError message={saveError} onRetry={handleAddEntry} />
                )}

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>PRODUCTION DATE (YYYY-MM-DD)</Text>
                  <TextInput
                    style={styles.textInput}
                    value={formDate}
                    onChangeText={setFormDate}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>CANS FILLED (UNITS) *</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. 24500"
                    placeholderTextColor={COLORS.slate400}
                    keyboardType="numeric"
                    value={formCansFilled}
                    onChangeText={setFormCansFilled}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>AD SLEEVES APPLIED *</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. 24500"
                    placeholderTextColor={COLORS.slate400}
                    keyboardType="numeric"
                    value={formStickersApplied}
                    onChangeText={setFormStickersApplied}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>PRODUCTION SHIFT NOTES</Text>
                  <TextInput
                    style={[styles.textInput, { height: 60, textAlignVertical: 'top' }]}
                    placeholder="Shift A & B run at rate..."
                    placeholderTextColor={COLORS.slate400}
                    value={formNotes}
                    onChangeText={setFormNotes}
                    multiline
                  />
                </View>

                <NativePressable
                  style={styles.submitBtn}
                  onPress={handleAddEntry}
                  disabled={isSaving || !formCansFilled || !formStickersApplied}
                  haptic="impactMedium"
                  scaleActive={0.98}
                >
                  {isSaving ? (
                    <ActivityIndicator size="small" color={COLORS.white} />
                  ) : (
                    <Text style={styles.submitBtnText}>Save Shift Output Log</Text>
                  )}
                </NativePressable>
              </View>
            </View>
          </View>
        </Modal>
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
    marginBottom: SPACING.xs,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  metricCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderLeftWidth: 4,
    ...SHADOWS.sm,
  },
  metricLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.slate400,
    letterSpacing: 0.5,
  },
  metricValue: {
    ...TYPOGRAPHY.lg,
    fontWeight: '900',
    marginTop: 2,
  },
  metricSub: {
    fontSize: 10,
    color: COLORS.slate500,
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    ...TYPOGRAPHY.xs,
    fontWeight: '800',
    color: COLORS.slate700,
    textTransform: 'uppercase',
  },
  logBtn: {
    backgroundColor: COLORS.waterPlantAccent,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.xs + 3,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    gap: 4,
  },
  logBtnText: {
    ...TYPOGRAPHY.xs,
    fontWeight: '800',
    color: COLORS.white,
  },
  logCard: {
    backgroundColor: COLORS.white,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.xs,
    ...SHADOWS.sm,
  },
  logTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dateText: {
    ...TYPOGRAPHY.xs,
    fontWeight: '800',
    color: COLORS.slate900,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.successBg,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    gap: 3,
  },
  verifiedText: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.successText,
  },
  logNumbersRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.xs,
  },
  numBox: {
    flex: 1,
    backgroundColor: COLORS.slate50,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  numLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.slate500,
  },
  numVal: {
    ...TYPOGRAPHY.md,
    fontWeight: '900',
    marginTop: 1,
  },
  notesRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: SPACING.xs,
  },
  notesText: {
    flex: 1,
    fontSize: 11,
    color: COLORS.slate600,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    width: '100%',
    maxWidth: 380,
    ...SHADOWS.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  modalTitle: {
    ...TYPOGRAPHY.base,
    fontWeight: '900',
    color: COLORS.slate900,
  },
  closeBtn: {
    padding: SPACING.xs,
  },
  formBody: {
    gap: SPACING.md,
  },
  inputGroup: {
    gap: 4,
  },
  inputLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.slate700,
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
  submitBtn: {
    backgroundColor: COLORS.slate900,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.xs,
  },
  submitBtnText: {
    ...TYPOGRAPHY.xs,
    fontWeight: '800',
    color: COLORS.white,
  },
});

export default WaterPlantOutputScreen;
