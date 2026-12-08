import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TextInput,
} from 'react-native';
import {
  X,
  Factory,
  ShieldCheck,
  Building2,
  Save,
  Truck,
  Printer,
  CheckCircle2,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { waterPlantApi } from '../../api/waterPlant';
import { COLORS, SPACING, RADIUS, TYPOGRAPHY, SHADOWS } from '../../constants/theme';
import { NativePressable } from '../../components/common/NativePressable';
import { AppleButton } from '../../components/common/AppleButton';

import ReactNativeHapticFeedback from 'react-native-haptic-feedback';

interface WaterPlantProfileModalProps {
  visible: boolean;
  onClose: () => void;
}

export const WaterPlantProfileModal: React.FC<WaterPlantProfileModalProps> = ({ visible, onClose }) => {
  const { user, updateProfile } = useAuth();

  const [plantName, setPlantName] = useState(
    user?.plantName || user?.companyName || user?.fullName || ''
  );
  const [isiNumber, setIsiNumber] = useState(
    user?.isiNumber ||
    user?.isi_registration_number ||
    user?.plant_profile?.isi_licence_number ||
    (user as any)?.isi_number ||
    (user as any)?.isi ||
    ''
  );
  const [dailyCapacity, setDailyCapacity] = useState(
    user?.dailyCapacity || (user?.plant_profile?.max_capacity ? `${user.plant_profile.max_capacity}` : '')
  );
  const [distributorCapacity, setDistributorCapacity] = useState(
    (user as any)?.distributorCapacity || ''
  );
  const [address, setAddress] = useState(user?.address || user?.plant_profile?.address || '');
  const [hasInhousePrinter, setHasInhousePrinter] = useState(Boolean(user?.plant_profile?.has_inhouse_printer));

  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleSave = async () => {
    const parsedCapacity = parseInt(dailyCapacity.replace(/[^0-9]/g, ''), 10);
    setIsSaving(true);
    setStatusMessage(null);
    try {
      await updateProfile({
        plantName,
        companyName: plantName,
        isiNumber,
        isi_registration_number: isiNumber,
        dailyCapacity,
        address,
      });

      if (Number.isFinite(parsedCapacity) && parsedCapacity > 0) {
        await waterPlantApi.saveCapacity({
          min_capacity: user?.plant_profile?.min_capacity ?? 0,
          max_capacity: parsedCapacity,
          has_inhouse_printer: hasInhousePrinter,
          city: user?.city || undefined,
        });
      }

      try {
        ReactNativeHapticFeedback.trigger('notificationSuccess', { enableVibrateFallback: true });
      } catch (e) {}
      onClose();
    } catch (e) {
      setStatusMessage('Failed to update plant profile');
    } finally {
      setIsSaving(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View style={styles.headerLeft}>
              <View style={styles.iconCircle}>
                <Factory size={20} color={COLORS.waterPlantAccent} />
              </View>
              <View>
                <Text style={styles.headerTitle}>Water Plant Facility & Licensing</Text>
                <Text style={styles.headerSubtitle}>ISI Certification and daily output specs</Text>
              </View>
            </View>
            <NativePressable
              onPress={onClose}
              style={styles.closeBtn}
              haptic="selection"
              hitSlop={8}
            >
              <X size={20} color={COLORS.slate400} />
            </NativePressable>
          </View>

          <ScrollView style={styles.scrollBody} showsVerticalScrollIndicator={false}>
            {statusMessage && (
              <View style={styles.statusBanner}>
                <CheckCircle2 size={16} color={COLORS.success} />
                <Text style={styles.statusBannerText}>{statusMessage}</Text>
              </View>
            )}

            <View style={styles.formCard}>
              <View style={styles.inputGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>WATER PLANT FACILITY NAME</Text>
                  <View style={styles.lockedBadge}>
                    <Text style={styles.lockedBadgeText}>Verified & Locked</Text>
                  </View>
                </View>
                <TextInput
                  style={[styles.input, styles.lockedInput]}
                  value={plantName}
                  placeholder="Not provided"
                  placeholderTextColor="#94A3B8"
                  editable={false}
                />
              </View>

              <View style={styles.inputGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>ISI LICENCE REGISTRATION NUMBER</Text>
                  <View style={styles.lockedBadge}>
                    <Text style={styles.lockedBadgeText}>Verified & Locked</Text>
                  </View>
                </View>
                <TextInput
                  style={[styles.input, styles.lockedInput, { fontFamily: 'monospace', fontWeight: '700' }]}
                  value={isiNumber}
                  placeholder="Not provided"
                  placeholderTextColor="#94A3B8"
                  editable={false}
                  autoCapitalize="characters"
                />
              </View>

              <View style={styles.inputGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>DAILY BOTTLING CAPACITY</Text>
                  <View style={styles.editableBadge}>
                    <Text style={styles.editableBadgeText}>Editable</Text>
                  </View>
                </View>
                <View style={styles.capacityInputContainer}>
                  <TextInput
                    style={[styles.input, styles.capacityInput]}
                    value={dailyCapacity}
                    onChangeText={(text) => {
                      const digits = text.replace(/[^0-9]/g, '');
                      setDailyCapacity(digits ? Number(digits).toLocaleString('en-IN') : '');
                    }}
                    keyboardType="number-pad"
                    placeholder="Enter daily capacity"
                    placeholderTextColor="#94A3B8"
                  />
                  <View style={styles.capacitySuffixBadge}>
                    <Text style={styles.capacitySuffixText}>cans/day</Text>
                  </View>
                </View>
              </View>

              <View style={styles.inputGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>FACILITY ADDRESS</Text>
                  <View style={styles.lockedBadge}>
                    <Text style={styles.lockedBadgeText}>Verified & Locked</Text>
                  </View>
                </View>
                <TextInput
                  style={[styles.input, styles.lockedInput, { minHeight: 48 }]}
                  value={address}
                  placeholder="Not provided"
                  placeholderTextColor="#94A3B8"
                  editable={false}
                  multiline
                />
              </View>
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <AppleButton
              title="Save Capacity Specs"
              variant="plant"
              size="md"
              loading={isSaving}
              onPress={handleSave}
              icon={<Save size={16} color={COLORS.white} />}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADIUS.xxl,
    borderTopRightRadius: RADIUS.xxl,
    maxHeight: '85%',
    paddingBottom: SPACING.xl,
    ...SHADOWS.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: SPACING.sm,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.waterPlantBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...TYPOGRAPHY.base,
    fontWeight: '900',
    color: COLORS.slate900,
  },
  headerSubtitle: {
    ...TYPOGRAPHY.xs,
    color: COLORS.slate500,
  },
  closeBtn: {
    padding: SPACING.xs,
  },
  scrollBody: {
    padding: SPACING.lg,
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
    marginBottom: SPACING.md,
  },
  statusBannerText: {
    ...TYPOGRAPHY.xs,
    fontWeight: '700',
    color: COLORS.successText,
  },
  formCard: {
    gap: SPACING.md,
  },
  inputGroup: {
    gap: 4,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  lockedBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    borderWidth: 0.8,
    borderColor: '#A7F3D0',
  },
  lockedBadgeText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#059669',
    textTransform: 'uppercase',
  },
  editableBadge: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    borderWidth: 0.8,
    borderColor: '#BAE6FD',
  },
  editableBadgeText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#0284C7',
    textTransform: 'uppercase',
  },
  label: {
    ...TYPOGRAPHY.xs,
    fontWeight: '800',
    color: COLORS.slate700,
  },
  input: {
    backgroundColor: COLORS.slate50,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    ...TYPOGRAPHY.xs,
    color: COLORS.slate900,
  },
  lockedInput: {
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    color: '#475569',
    fontWeight: '700',
  },
  capacityInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  capacityInput: {
    flex: 1,
    paddingRight: 80,
    fontWeight: '700',
    borderColor: '#0284C7',
    backgroundColor: '#FFFFFF',
  },
  capacitySuffixBadge: {
    position: 'absolute',
    right: 8,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  capacitySuffixText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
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
  checkboxSubtext: {
    fontSize: 10,
    color: COLORS.slate500,
  },
  modalFooter: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
  },
  saveBtn: {
    backgroundColor: COLORS.slate900,
    borderRadius: RADIUS.lg,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  saveBtnText: {
    ...TYPOGRAPHY.sm,
    fontWeight: '800',
    color: COLORS.white,
  },
});

export default WaterPlantProfileModal;
