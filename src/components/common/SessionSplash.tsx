import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { COLORS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';

const O_MARK = require('../../../assets/branding/offfline-o-mark.png');

/**
 * Full-screen splash for session restore. Unlike a modal overlay it is part of the screen, so
 * there is no dim-then-dismiss flash. The mark stays hidden for the first 200ms so quick restores
 * never show it, then fades in and breathes gently.
 */
export const SessionSplash: React.FC<{ message?: string }> = ({ message = 'Restoring your session…' }) => {
  const reduced = useReducedMotion();
  const [armed, setArmed] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const t = setTimeout(() => setArmed(true), 200);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!armed) return;
    Animated.timing(fade, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [armed, reduced, fade, breathe]);

  return (
    <View style={styles.root} accessibilityRole="progressbar" accessibilityLabel={message}>
      <Animated.View
        style={{
          alignItems: 'center',
          opacity: fade,
          transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }],
        }}
      >
        <Image source={O_MARK} style={styles.logo} resizeMode="contain" accessibilityLabel="Offfline" />
      </Animated.View>
      <Animated.Text style={[styles.text, { opacity: fade }]}>{message}</Animated.Text>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.lg,
  },
  logo: { width: 52, height: 52 },
  text: {
    ...TYPOGRAPHY.sm,
    fontWeight: '600',
    color: COLORS.slate500,
  },
});

export default SessionSplash;
