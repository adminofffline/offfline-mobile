import React, { useEffect } from 'react';
import { View, Animated, Easing, StyleSheet } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';

// One animation drives every skeleton block on screen (instead of one loop per block).
const sharedPulse = new Animated.Value(0);
let pulseUsers = 0;
let pulseLoop: Animated.CompositeAnimation | null = null;

function retainPulse() {
  if (pulseUsers++ === 0) {
    pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sharedPulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(sharedPulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    pulseLoop.start();
  }
}

function releasePulse() {
  if (--pulseUsers === 0) {
    pulseLoop?.stop();
    pulseLoop = null;
  }
}

const pulseOpacity = sharedPulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });

export const SkeletonBlock: React.FC<{ style?: any; borderRadius?: number }> = ({
  style,
  borderRadius = RADIUS.sm,
}) => {
  useEffect(() => {
    retainPulse();
    return releasePulse;
  }, []);

  return (
    <Animated.View
      style={[{ backgroundColor: COLORS.line, borderRadius, opacity: pulseOpacity }, style]}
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
