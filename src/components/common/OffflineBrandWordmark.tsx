import React from 'react';
import { View, Text, Image, StyleSheet, StyleProp, ViewStyle, TextStyle } from 'react-native';

const LOGO = require('../../../assets/branding/offfline-logo.png');
const LOGO_WHITE = require('../../../assets/branding/offfline-logo-white.png');
const LOGO_ASPECT = 764 / 195; // source image width / height

const LOGO_HEIGHT = { sm: 20, md: 24, lg: 30, xl: 36 } as const;

export interface OffflineBrandWordmarkProps {
  pageTitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  align?: 'left' | 'center' | 'right';
  theme?: 'light' | 'dark';
  style?: StyleProp<ViewStyle>;
  pageTitleStyle?: StyleProp<TextStyle>;
}

export const OffflineBrandWordmark: React.FC<OffflineBrandWordmarkProps> = ({
  pageTitle,
  size = 'md',
  align = 'left',
  theme = 'light',
  style,
  pageTitleStyle,
}) => {
  const isDark = theme === 'dark';

  const getSizeStyles = () => {
    switch (size) {
      case 'sm':
        return { pageTitle: styles.pageTitleSm };
      case 'lg':
        return { pageTitle: styles.pageTitleLg };
      case 'xl':
        return { pageTitle: styles.pageTitleXl };
      case 'md':
      default:
        return { pageTitle: styles.pageTitleMd };
    }
  };

  const s = getSizeStyles();

  return (
    <View
      style={[
        styles.container,
        align === 'center' && styles.alignCenter,
        align === 'right' && styles.alignRight,
        style,
      ]}
    >
      <Image
        source={isDark ? LOGO_WHITE : LOGO}
        style={{ height: LOGO_HEIGHT[size], width: LOGO_HEIGHT[size] * LOGO_ASPECT }}
        resizeMode="contain"
        accessibilityRole="image"
        accessibilityLabel="Offfline"
      />
      {pageTitle ? (
        <Text
          style={[
            styles.pageTitle,
            s.pageTitle,
            isDark && styles.pageTitleDark,
            pageTitleStyle,
          ]}
          numberOfLines={1}
        >
          {pageTitle}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  alignCenter: {
    alignItems: 'center',
  },
  alignRight: {
    alignItems: 'flex-end',
  },
  pageTitle: {
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginTop: 4,
    includeFontPadding: false,
  },
  pageTitleDark: {
    color: '#94A3B8',
  },
  // Sizes
  pageTitleSm: {
    fontSize: 9,
    marginTop: 1,
  },
  pageTitleMd: {
    fontSize: 10,
    marginTop: 1.5,
  },
  pageTitleLg: {
    fontSize: 11.5,
    marginTop: 2,
  },
  pageTitleXl: {
    fontSize: 13,
    marginTop: 3,
  },
});

export default OffflineBrandWordmark;
