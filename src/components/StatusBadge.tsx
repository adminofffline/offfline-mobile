import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { CheckCircle2, Clock, AlertTriangle, XCircle } from 'lucide-react-native';
import { COLORS, SPACING, RADIUS, TYPOGRAPHY } from '../constants/theme';
import { useLabels } from '../context/BootstrapContext';

interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md';
}

// Display text and tone come from the backend (bootstrap.labels); this component only maps a tone to theme colours.
const LABEL_GROUPS = ['work_order_status', 'settlement_status', 'campaign_stage', 'scan_stage'] as const;

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md' }) => {
  const workOrder = useLabels(LABEL_GROUPS[0]);
  const settlement = useLabels(LABEL_GROUPS[1]);
  const campaign = useLabels(LABEL_GROUPS[2]);
  const scan = useLabels(LABEL_GROUPS[3]);
  const key = String(status || '').trim();
  const entry = [workOrder, settlement, campaign, scan]
    .map((group) => group[key] || group[key.toUpperCase()] || group[key.toUpperCase().replace(/\s+/g, '_')])
    .find(Boolean);

  const tone = entry?.tone || 'neutral';
  const label = entry?.label || key;
  const iconSize = size === 'sm' ? 10 : 12;

  let bg = COLORS.slate100;
  let border = COLORS.slate200;
  let text = COLORS.slate700;
  let icon = <Clock size={iconSize} color={text} />;

  if (tone === 'success') {
    bg = COLORS.successBg;
    border = COLORS.successBorder;
    text = COLORS.successText;
    icon = <CheckCircle2 size={iconSize} color={text} />;
  } else if (tone === 'info' || tone === 'progress') {
    bg = COLORS.waterPlantBg;
    border = COLORS.waterPlantBorder;
    text = COLORS.waterPlantText;
    icon = <Clock size={iconSize} color={text} />;
  } else if (tone === 'warning' || tone === 'pending') {
    bg = COLORS.warningBg;
    border = COLORS.warningBorder;
    text = COLORS.warningText;
    icon = <AlertTriangle size={iconSize} color={text} />;
  } else if (tone === 'danger' || tone === 'error') {
    bg = COLORS.errorBg;
    border = COLORS.errorBorder;
    text = COLORS.errorText;
    icon = <XCircle size={iconSize} color={text} />;
  }

  return (
    <View style={[styles.badge, { backgroundColor: bg, borderColor: border }, size === 'sm' && styles.badgeSm]}>
      {icon}
      <Text style={[styles.badgeText, { color: text }, size === 'sm' && styles.badgeTextSm]}>
        {label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    gap: 4,
    alignSelf: 'flex-start',
  },
  badgeSm: {
    paddingHorizontal: SPACING.xs + 2,
    paddingVertical: 2,
    gap: 3,
  },
  badgeText: {
    ...TYPOGRAPHY.xs,
    fontWeight: '800',
  },
  badgeTextSm: {
    fontSize: 9,
    lineHeight: 12,
  },
});

export default StatusBadge;
