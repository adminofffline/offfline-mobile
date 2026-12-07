import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { AlertCircle, RefreshCw, WifiOff, Inbox } from 'lucide-react-native';
import { COLORS, SPACING, RADIUS, TYPOGRAPHY } from '../../constants/theme';
import { NativePressable } from './NativePressable';

export const RetryAction: React.FC<{ onRetry: () => void; label?: string; disabled?: boolean }> = ({
  onRetry,
  label = 'Try Again',
  disabled = false,
}) => (
  <NativePressable
    style={[styles.retryBtn, disabled && { opacity: 0.6 }]}
    onPress={onRetry}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={label}
  >
    <RefreshCw size={14} color={COLORS.white} />
    <Text style={styles.retryBtnText}>{label}</Text>
  </NativePressable>
);

export const InlineError: React.FC<{
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}> = ({ message, onRetry, retryLabel = 'Retry' }) => (
  <View style={styles.inlineBox} accessibilityRole="alert">
    <AlertCircle size={16} color={COLORS.warningText} />
    <Text style={styles.inlineText}>{message}</Text>
    {onRetry ? (
      <NativePressable
        style={styles.inlineRetry}
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel={retryLabel}
      >
        <Text style={styles.inlineRetryText}>{retryLabel}</Text>
      </NativePressable>
    ) : null}
  </View>
);

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
}> = ({ title = 'Unable to Load Data', message, onRetry }) => (
  <View style={styles.card} accessibilityRole="alert">
    <View style={styles.iconWrap}>
      <AlertCircle size={24} color={COLORS.warning} />
    </View>
    <Text style={styles.title}>{title}</Text>
    <Text style={styles.message}>{message}</Text>
    {onRetry ? <RetryAction onRetry={onRetry} /> : null}
  </View>
);

export const OfflineState: React.FC<{
  message?: string;
  onRetry?: () => void;
}> = ({ message = 'You appear to be offline. Reconnect to load the latest updates.', onRetry }) => (
  <View style={styles.card} accessibilityRole="alert">
    <View style={styles.iconWrap}>
      <WifiOff size={24} color={COLORS.slate600} />
    </View>
    <Text style={styles.title}>Offline</Text>
    <Text style={styles.message}>{message}</Text>
    {onRetry ? <RetryAction onRetry={onRetry} label="Reconnect" /> : null}
  </View>
);

export const EmptyState: React.FC<{
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}> = ({ title, message, actionLabel, onAction, icon }) => (
  <View style={styles.emptyCard}>
    <View style={styles.emptyIconWrap}>
      {icon || <Inbox size={26} color={COLORS.slate400} />}
    </View>
    <Text style={styles.title}>{title}</Text>
    <Text style={styles.message}>{message}</Text>
    {actionLabel && onAction ? <RetryAction onRetry={onAction} label={actionLabel} /> : null}
  </View>
);

export const MetricState: React.FC<{
  loading?: boolean;
  error?: string | null;
  value?: string | number | null;
  onRetry?: () => void;
  valueStyle?: any;
}> = ({ loading, error, value, onRetry, valueStyle }) => {
  if (loading && (value === null || value === undefined)) {
    return <ActivityIndicator size="small" color={COLORS.info} />;
  }
  if (error && (value === null || value === undefined)) {
    return (
      <View style={styles.metricUnavailableRow}>
        <Text style={[styles.metricUnavailable, valueStyle]}>—</Text>
        {onRetry ? (
          <NativePressable onPress={onRetry} accessibilityRole="button" accessibilityLabel="Retry metric">
            <RefreshCw size={12} color={COLORS.info} />
          </NativePressable>
        ) : null}
      </View>
    );
  }
  if (value === null || value === undefined) {
    return <Text style={[styles.metricUnavailable, valueStyle]}>—</Text>;
  }
  return <Text style={valueStyle}>{String(value)}</Text>;
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginVertical: SPACING.sm,
  },
  emptyCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    padding: SPACING.xxl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    marginVertical: SPACING.sm,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.warningBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  emptyIconWrap: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.slate100,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  title: {
    ...TYPOGRAPHY.base,
    fontWeight: '700',
    color: COLORS.slate900,
    textAlign: 'center',
  },
  message: {
    ...TYPOGRAPHY.sm,
    color: COLORS.slate600,
    textAlign: 'center',
    marginTop: SPACING.xs,
    marginBottom: SPACING.md,
    lineHeight: 18,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    backgroundColor: COLORS.info,
    paddingVertical: 10,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.md,
    minHeight: 40,
  },
  retryBtnText: {
    ...TYPOGRAPHY.sm,
    fontWeight: '700',
    color: COLORS.white,
  },
  inlineBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    marginVertical: SPACING.xs,
  },
  inlineText: {
    flex: 1,
    ...TYPOGRAPHY.sm,
    color: COLORS.warningText,
    fontWeight: '600',
  },
  inlineRetry: {
    paddingVertical: 4,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
  },
  inlineRetryText: {
    ...TYPOGRAPHY.xs,
    fontWeight: '700',
    color: COLORS.warningText,
  },
  metricUnavailableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  metricUnavailable: {
    color: COLORS.slate400,
    fontWeight: '700',
  },
});
