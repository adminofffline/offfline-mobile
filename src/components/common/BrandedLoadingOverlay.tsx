import React from 'react';
import { Modal, View, Text, Image, ActivityIndicator, StyleSheet } from 'react-native';
import { COLORS, SPACING, RADIUS, TYPOGRAPHY } from '../../constants/theme';

const O_MARK = require('../../../assets/branding/offfline-o-mark.png');

export const BrandedLoadingOverlay: React.FC<{
  visible: boolean;
  message?: string;
}> = ({ visible, message = 'Processing...' }) => {
  if (!visible) return null;

  return (
    <Modal transparent visible={visible} animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Image source={O_MARK} style={styles.logo} resizeMode="contain" accessibilityLabel="Offfline" />
          <ActivityIndicator size="small" color={COLORS.info} style={{ marginTop: SPACING.sm }} />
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
    minWidth: 180,
  },
  logo: {
    width: 44,
    height: 44,
  },
  text: {
    ...TYPOGRAPHY.sm,
    fontWeight: '700',
    color: COLORS.slate800,
    marginTop: SPACING.sm,
    textAlign: 'center',
  },
});

export default BrandedLoadingOverlay;
