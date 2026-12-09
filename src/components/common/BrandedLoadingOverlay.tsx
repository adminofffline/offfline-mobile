import React, { useEffect, useRef } from 'react';
import { Modal, View, Text, Image, Animated, Easing, StyleSheet } from 'react-native';
import { COLORS, SPACING, RADIUS, TYPOGRAPHY } from '../../constants/theme';

const O_MARK = require('../../../assets/branding/offfline-o-mark.png');

/** Logo that breathes inside a soft expanding ring. */
const PulsingMark: React.FC = () => {
  const breathe = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const breatheLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    const ringLoop = Animated.loop(
      Animated.timing(ring, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true })
    );
    breatheLoop.start();
    ringLoop.start();
    return () => {
      breatheLoop.stop();
      ringLoop.stop();
    };
  }, [breathe, ring]);

  const scale = breathe.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.08] });
  const ringScale = ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.9] });
  const ringOpacity = ring.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] });

  return (
    <View style={styles.markWrap}>
      <Animated.View style={[styles.ring, { opacity: ringOpacity, transform: [{ scale: ringScale }] }]} />
      <Animated.Image
        source={O_MARK}
        style={[styles.logo, { transform: [{ scale }] }]}
        resizeMode="contain"
        accessibilityLabel="Offfline"
      />
    </View>
  );
};

export const BrandedLoadingOverlay: React.FC<{
  visible: boolean;
  message?: string;
}> = ({ visible, message = 'Processing...' }) => {
  if (!visible) return null;

  return (
    <Modal transparent visible={visible} animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop} accessibilityRole="progressbar" accessibilityLabel={message}>
        <View style={styles.card}>
          <PulsingMark />
          <Text style={styles.text}>{message}</Text>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 28, 36, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.xl,
    paddingVertical: SPACING.xl,
    paddingHorizontal: SPACING.xxl,
    alignItems: 'center',
    minWidth: 200,
  },
  markWrap: {
    width: 76,
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.info,
  },
  logo: {
    width: 48,
    height: 48,
  },
  text: {
    ...TYPOGRAPHY.sm,
    fontWeight: '700',
    color: COLORS.slate800,
    marginTop: SPACING.md,
    textAlign: 'center',
  },
});

export default BrandedLoadingOverlay;
