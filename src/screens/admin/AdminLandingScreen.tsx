import React, { useMemo } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView } from 'react-native';
import { LogOut } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { useBootstrap, useBootstrapSection, useCounters } from '../../context/BootstrapContext';
import { COLORS, SPACING, RADIUS, TYPOGRAPHY } from '../../constants/theme';
import { NativePressable } from '../../components/common/NativePressable';

const humanize = (key: string) => key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

/**
 * Read-only landing for an ADMIN session. Everything shown is the backend's bootstrap `dashboard.stats`
 * and counters; the admin tools themselves live on the web portal.
 */
export const AdminLandingScreen: React.FC = () => {
  const { signOut, user } = useAuth();
  const { reload } = useBootstrap();
  const { data: dashboard, error, retry } = useBootstrapSection('dashboard');
  const { pendingActions, notificationsUnread } = useCounters();

  const stats = useMemo(() => {
    const raw = (dashboard as any)?.stats;
    if (!raw || typeof raw !== 'object') return [] as Array<[string, string]>;
    return Object.entries(raw)
      .filter(([, v]) => typeof v === 'number' || typeof v === 'string')
      .map(([k, v]) => [humanize(k), String(v)] as [string, string]);
  }, [dashboard]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>{user?.fullName || ''}</Text>
        <Text style={styles.desc}>Overview only. Admin tools are available on the Offfline web portal.</Text>

        <View style={styles.row}>
          <View style={styles.tile}><Text style={styles.tileValue}>{pendingActions}</Text><Text style={styles.tileLabel}>Pending actions</Text></View>
          <View style={styles.tile}><Text style={styles.tileValue}>{notificationsUnread}</Text><Text style={styles.tileLabel}>Unread notifications</Text></View>
        </View>

        {error ? (
          <NativePressable style={styles.retryBtn} onPress={retry} haptic="impactLight" scaleActive={0.96}>
            <Text style={styles.retryText}>Overview unavailable. Tap to retry</Text>
          </NativePressable>
        ) : (
          stats.map(([label, value]) => (
            <View key={label} style={styles.statRow}>
              <Text style={styles.statLabel}>{label}</Text>
              <Text style={styles.statValue}>{value}</Text>
            </View>
          ))
        )}

        <NativePressable style={styles.retryBtn} onPress={() => { reload(); }} haptic="impactLight" scaleActive={0.96}>
          <Text style={styles.retryText}>Refresh</Text>
        </NativePressable>
        <NativePressable style={styles.logoutBtn} onPress={signOut} haptic="impactMedium" scaleActive={0.96}>
          <LogOut size={16} color={COLORS.error} />
          <Text style={styles.logoutBtnText}>Sign Out</Text>
        </NativePressable>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  container: { padding: SPACING.lg, gap: SPACING.md },
  title: { ...TYPOGRAPHY.xxl, color: COLORS.slate900 },
  desc: { ...TYPOGRAPHY.base, color: COLORS.slate500 },
  row: { flexDirection: 'row', gap: SPACING.md },
  tile: { flex: 1, padding: SPACING.md, borderRadius: RADIUS.md, backgroundColor: COLORS.cardBackground },
  tileValue: { ...TYPOGRAPHY.xxl, color: COLORS.slate900 },
  tileLabel: { ...TYPOGRAPHY.sm, color: COLORS.slate500 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: SPACING.sm },
  statLabel: { ...TYPOGRAPHY.base, color: COLORS.slate500 },
  statValue: { ...TYPOGRAPHY.base, color: COLORS.slate900 },
  retryBtn: { alignItems: 'center', padding: SPACING.md, borderRadius: RADIUS.md, backgroundColor: COLORS.cardBackground },
  retryText: { ...TYPOGRAPHY.base, color: COLORS.slate900 },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, padding: SPACING.md },
  logoutBtnText: { ...TYPOGRAPHY.base, color: COLORS.error },
});
