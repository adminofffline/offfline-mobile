import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, Modal, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { X } from 'lucide-react-native';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { CONFIG } from '../constants/config';
import { SecureStorage } from '../utils/secureStorage';
import { COLORS, SPACING, RADIUS, TYPOGRAPHY } from '../constants/theme';
import { DiagnosticEntry, getDiagnostics, subscribeDiagnostics } from '../utils/diagnostics';

interface CheckRow {
  label: string;
  ok: boolean;
  status: number | null;
  ms: number;
  detail: string;
  /** Sizes of what the server returned. */
  got: string;
}

const CHECKS: { label: string; path: string }[] = [
  { label: 'Server reachable', path: '/health' },
  { label: 'Signed in (me)', path: '/me' },
  { label: 'Bootstrap', path: '/bootstrap' },
  { label: "Today's scans", path: '/scans?today_only=true' },
  { label: 'Work orders', path: '/work-orders' },
];

/** What came back, without the data itself: list sizes and counters, e.g. "scans[0] total=0". */
function summarise(value: unknown, depth = 0): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
  const parts: string[] = [];
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    if (key === 'success') continue;
    if (Array.isArray(v)) parts.push(`${key}[${v.length}]`);
    else if (typeof v === 'number') parts.push(`${key}=${v}`);
    else if (v && typeof v === 'object' && depth < 1 && key === 'dashboard') parts.push(`dashboard{ ${summarise(v, depth + 1)} }`);
    else if (v && typeof v === 'object' && depth >= 1) {
      const inner = Object.entries(v as Record<string, unknown>).find(([, x]) => Array.isArray(x));
      parts.push(inner ? `${key}.${inner[0]}[${(inner[1] as unknown[]).length}]` : key);
    }
  }
  return parts.join(' ');
}

const time = (at: number) => new Date(at).toLocaleTimeString('en-IN', { hour12: false });

export const DiagnosticsModal: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  const { user } = useAuth();
  const [recent, setRecent] = useState<DiagnosticEntry[]>(getDiagnostics());
  const [rows, setRows] = useState<CheckRow[] | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!visible) return undefined;
    setRecent(getDiagnostics());
    return subscribeDiagnostics(() => setRecent(getDiagnostics()));
  }, [visible]);

  const runChecks = useCallback(async () => {
    setRunning(true);
    const out: CheckRow[] = [];
    for (const check of CHECKS) {
      const started = Date.now();
      try {
        const res = await api.get(check.path, { validateStatus: () => true });
        const ok = res.status >= 200 && res.status < 300;
        const body = res.data as { code?: string; message?: string } | undefined;
        out.push({
          label: check.label,
          ok,
          status: res.status,
          ms: Date.now() - started,
          detail: ok ? '' : [body?.code, body?.message].filter(Boolean).join(': ').slice(0, 160),
          got: ok && check.path !== '/me' ? summarise(res.data).slice(0, 400) : '',
        });
      } catch (e: any) {
        out.push({ label: check.label, ok: false, status: null, ms: Date.now() - started, detail: String(e?.message || e).slice(0, 160), got: '' });
      }
      setRows([...out]);
    }
    setRunning(false);
  }, []);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.screen}>
        <View style={styles.header}>
          <Text style={styles.title}>Diagnostics</Text>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityLabel="Close">
            <X size={22} color={COLORS.slate800} />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          <View style={styles.card}>
            <Text style={styles.kv}>App: {CONFIG.APP_NAME} {CONFIG.APP_VERSION} ({CONFIG.PLATFORM})</Text>
            <Text style={styles.kv}>API: {CONFIG.API_BASE_URL}</Text>
            <Text style={styles.kv}>Account: {user?.role || 'none'} ...{String(user?._id || '').slice(-6)}</Text>
            <Text style={styles.kv}>Session token: {SecureStorage.getCachedToken() ? 'present' : 'missing'}</Text>
          </View>

          <TouchableOpacity style={[styles.btn, running && styles.btnDisabled]} onPress={runChecks} disabled={running} activeOpacity={0.8}>
            {running ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.btnText}>Run connection check</Text>}
          </TouchableOpacity>

          {rows && (
            <View style={styles.card}>
              {rows.map((r) => (
                <View key={r.label} style={styles.row}>
                  <Text style={[styles.badge, r.ok ? styles.ok : styles.fail]}>{r.ok ? 'OK' : 'FAIL'}</Text>
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle}>{r.label}  <Text style={styles.muted}>{r.status ?? 'no response'} - {r.ms} ms</Text></Text>
                    {!!r.detail && <Text style={styles.detail}>{r.detail}</Text>}
                    {!!r.got && <Text style={styles.got}>{r.got}</Text>}
                  </View>
                </View>
              ))}
            </View>
          )}

          <Text style={styles.section}>Recent requests</Text>
          <View style={styles.card}>
            {recent.length === 0 ? (
              <Text style={styles.muted}>No requests yet.</Text>
            ) : (
              recent.map((e, i) => {
                const ok = e.status !== null && e.status >= 200 && e.status < 400;
                return (
                  <View key={`${e.at}-${i}`} style={styles.row}>
                    <Text style={[styles.badge, ok ? styles.ok : styles.fail]}>{e.status ?? 'ERR'}</Text>
                    <View style={styles.rowText}>
                      <Text style={styles.rowTitle}>{e.method} {e.path}</Text>
                      <Text style={styles.muted}>{time(e.at)}{e.ms !== null ? ` - ${e.ms} ms` : ''}</Text>
                      {!!e.detail && <Text style={styles.detail}>{e.detail}</Text>}
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xxl,
    paddingBottom: SPACING.md,
  },
  title: { ...TYPOGRAPHY.xxl, fontWeight: '800', color: COLORS.slate900 },
  body: { padding: SPACING.lg, gap: SPACING.md },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    gap: SPACING.sm,
  },
  kv: { ...TYPOGRAPHY.sm, color: COLORS.slate800 },
  btn: { backgroundColor: COLORS.slate900, borderRadius: RADIUS.lg, paddingVertical: SPACING.md, alignItems: 'center' },
  btnDisabled: { opacity: 0.6 },
  btnText: { ...TYPOGRAPHY.base, fontWeight: '700', color: COLORS.white },
  section: { ...TYPOGRAPHY.sm, fontWeight: '800', color: COLORS.slate500, marginTop: SPACING.sm },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm },
  rowText: { flex: 1 },
  rowTitle: { ...TYPOGRAPHY.sm, fontWeight: '700', color: COLORS.slate900 },
  muted: { ...TYPOGRAPHY.sm, color: COLORS.slate500, fontWeight: '400' },
  detail: { ...TYPOGRAPHY.sm, color: COLORS.error, marginTop: 2 },
  got: { ...TYPOGRAPHY.sm, color: COLORS.slate700, marginTop: 2 },
  badge: { minWidth: 44, textAlign: 'center', borderRadius: RADIUS.sm, overflow: 'hidden', paddingVertical: 2, paddingHorizontal: 6, ...TYPOGRAPHY.sm, fontWeight: '800' },
  ok: { backgroundColor: '#DCFCE7', color: '#166534' },
  fail: { backgroundColor: '#FEE2E2', color: '#991B1B' },
});

export default DiagnosticsModal;
