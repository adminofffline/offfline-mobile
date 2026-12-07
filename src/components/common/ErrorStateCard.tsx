import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertCircle, RotateCcw } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import { NativePressable } from './NativePressable';

interface ErrorStateCardProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export const ErrorStateCard: React.FC<ErrorStateCardProps> = ({
  title = 'Unable to load data',
  message,
  onRetry,
  retryLabel = 'Retry',
}) => {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <AlertCircle size={18} color={COLORS.error} />
        <Text style={styles.title}>{title}</Text>
      </View>
      <Text style={styles.message}>{message}</Text>
      {onRetry && (
        <NativePressable style={styles.retryBtn} onPress={onRetry} hapticType="selection">
          <RotateCcw size={13} color={COLORS.white} />
          <Text style={styles.retryText}>{retryLabel}</Text>
        </NativePressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.errorBorder,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    gap: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    ...TYPOGRAPHY.xs,
    fontWeight: '800',
    color: COLORS.errorText,
  },
  message: {
    ...TYPOGRAPHY.xs,
    color: COLORS.slate700,
    lineHeight: 16,
  },
  retryBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.slate900,
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    marginTop: 4,
  },
  retryText: {
    ...TYPOGRAPHY.xs,
    fontWeight: '700',
    color: COLORS.white,
  },
});

export default ErrorStateCard;
