import React, { useEffect, useState } from 'react';
import { View, Animated, Easing, StyleSheet } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';

/**
 * One shared sweep drives every block on screen, so a whole skeleton shimmers in sync
 * (and costs one animation, not one per block).
 */
const SWEEP_MS = 1300;
const sweep = new Animated.Value(0);
let sweepUsers = 0;
let sweepLoop: Animated.CompositeAnimation | null = null;

function retainSweep() {
  sweepUsers += 1;
  if (sweepUsers === 1) {
    sweep.setValue(0);
    sweepLoop = Animated.loop(
      Animated.timing(sweep, { toValue: 1, duration: SWEEP_MS, easing: Easing.inOut(Easing.ease), useNativeDriver: true })
    );
    sweepLoop.start();
  }
}

function releaseSweep() {
  sweepUsers = Math.max(0, sweepUsers - 1);
  if (sweepUsers === 0 && sweepLoop) {
    sweepLoop.stop();
    sweepLoop = null;
  }
}

export const SkeletonBlock: React.FC<{ style?: any; borderRadius?: number }> = ({
  style,
  borderRadius = RADIUS.sm,
}) => {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    retainSweep();
    return releaseSweep;
  }, []);

  const bandWidth = Math.max(60, width * 0.55);
  const translateX = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-bandWidth, width + bandWidth],
  });

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[{ backgroundColor: COLORS.slate200, borderRadius, overflow: 'hidden' }, style]}
    >
      {width > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[styles.band, { width: bandWidth, transform: [{ translateX }, { skewX: '-18deg' }] }]}
        />
      )}
    </View>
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
  band: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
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
