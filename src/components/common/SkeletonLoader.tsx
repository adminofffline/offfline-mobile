import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';

export const SkeletonBlock: React.FC<{ style?: any; borderRadius?: number }> = ({
  style,
  borderRadius = RADIUS.sm,
}) => {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.9, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[
        { backgroundColor: COLORS.slate200, borderRadius, opacity: pulse },
        style,
      ]}
    />
  );
};

export const ListItemSkeleton: React.FC = () => (
  <View style={styles.card}>
    <View style={styles.row}>
      <SkeletonBlock style={styles.avatar} borderRadius={RADIUS.full} />
      <View style={styles.col}>
        <SkeletonBlock style={{ height: 14, width: '65%' }} />
        <SkeletonBlock style={{ height: 11, width: '42%', marginTop: 8 }} />
      </View>
    </View>
    <SkeletonBlock style={{ height: 11, width: '90%', marginTop: 12 }} />
  </View>
);

export const MetricRowSkeleton: React.FC = () => (
  <View style={styles.metricRow}>
    {[0, 1].map((i) => (
      <View key={i} style={styles.metricCard}>
        <SkeletonBlock style={{ height: 11, width: '50%' }} />
        <SkeletonBlock style={{ height: 22, width: '65%', marginTop: 10 }} />
      </View>
    ))}
  </View>
);

export const ScreenSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <View style={styles.container} accessibilityLabel="Loading content">
    <MetricRowSkeleton />
    {Array.from({ length: count }).map((_, i) => (
      <ListItemSkeleton key={i} />
    ))}
  </View>
);

const styles = StyleSheet.create({
  container: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  metricRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  metricCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  avatar: {
    width: 38,
    height: 38,
  },
  col: {
    flex: 1,
  },
});

export default ScreenSkeleton;
