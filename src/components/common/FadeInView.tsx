import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleProp, ViewStyle } from 'react-native';
import { MOTION } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';

export interface FadeInViewProps {
  children: React.ReactNode;
  /** Milliseconds to wait before starting. Use index * MOTION.stagger for staggered lists. */
  delay?: number;
  duration?: number;
  /** Vertical lift in px the content rises from. */
  offset?: number;
  style?: StyleProp<ViewStyle>;
}

/** Fades and lifts its children in once on mount. Native-driven, and instant for reduced motion. */
export const FadeInView: React.FC<FadeInViewProps> = ({
  children,
  delay = 0,
  duration = MOTION.slow,
  offset = MOTION.enterOffset,
  style,
}) => {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(reduced ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [progress, reduced, delay, duration]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [offset, 0] }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

export default FadeInView;
