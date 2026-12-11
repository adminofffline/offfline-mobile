import React from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { List, QrCode, ScanLine, Search, TrendingUp, Truck } from 'lucide-react-native';
import { NativePressable } from '../../components/common/NativePressable';
import { COLORS } from '../../constants/theme';

const WATER_CAN = require('../../../assets/branding/hero-water-can.webp');

export type DistributorTab = 'scan-reports' | 'settlement-report';

const TABS = [
  { key: 'scan-reports', label: 'Scan report', icon: List },
  { key: 'settlement-report', label: 'Settlements', icon: TrendingUp },
] as const;

export function DeliveryOverviewHero({ date }: { date: string }) {
  const { fontScale, width } = useWindowDimensions();
  const expandedCopy = fontScale > 1.2 || width < 340;

  return (
    <View style={styles.hero}>
      <View
        style={[StyleSheet.absoluteFill, expandedCopy && styles.mutedArt]}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <View style={styles.heroLeaf} />
        <View style={styles.heroContour} />
        <View style={styles.heroHalo} />
        <View style={styles.canShadow} />
        <Image source={WATER_CAN} resizeMode="contain" style={styles.can} fadeDuration={0} />
      </View>
      <View style={[styles.heroCopy, expandedCopy && styles.heroCopyExpanded]}>
        <View style={styles.heroDate}>
          <Truck color={COLORS.brandBlueDeep} size={15} />
          <Text style={styles.heroDateLabel}>Today · {date}</Text>
        </View>
        <Text accessibilityRole="header" style={styles.heroTitle}>
          Delivery{'\n'}<Text style={styles.heroAccent}>overview</Text>
        </Text>
      </View>
    </View>
  );
}

export function ScanReportIllustration({ searching }: { searching: boolean }) {
  return (
    <View
      style={styles.illustration}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <View style={styles.illustrationLeaf} />
      <View style={styles.illustrationLine} />
      <View style={styles.codePaper}>
        {searching ? <Search color={COLORS.brandBlueDeep} size={27} /> : <QrCode color={COLORS.brandBlueDeep} size={27} />}
      </View>
      {!searching && (
        <View style={styles.scanDot}>
          <ScanLine color={COLORS.white} size={13} />
        </View>
      )}
    </View>
  );
}

export function DistributorDashboardDock({
  activeTab,
  onSelectTab,
  onScan,
}: {
  activeTab: DistributorTab;
  onSelectTab: (tab: DistributorTab) => void;
  onScan?: () => void;
}) {
  const renderTab = ({ key, label, icon: Icon }: (typeof TABS)[number]) => {
    const selected = activeTab === key;

    return (
      <NativePressable
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        style={[styles.dockTab, selected && styles.dockTabSelected]}
        hitSlop={0}
        onPress={() => onSelectTab(key)}
        haptic="selection"
      >
        <Icon size={19} color={selected ? COLORS.brandBlueDeep : COLORS.slate600} />
        <Text style={[styles.dockLabel, selected && styles.dockLabelSelected]}>{label}</Text>
      </NativePressable>
    );
  };

  return (
    <View style={styles.dock}>
      {renderTab(TABS[0])}
      {onScan && (
        <NativePressable
          accessibilityRole="button"
          accessibilityLabel="Scan bottle delivery"
          style={styles.dockScanner}
          onPress={onScan}
          haptic="impactMedium"
          hitSlop={0}
        >
          <ScanLine size={24} color={COLORS.white} />
        </NativePressable>
      )}
      {renderTab(TABS[1])}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    position: 'relative',
    overflow: 'hidden',
    minHeight: 167,
    justifyContent: 'center',
    padding: 19,
    backgroundColor: '#DFEBFF',
    borderColor: '#CBDDFB',
    borderWidth: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 6,
    borderBottomRightRadius: 28,
    borderBottomLeftRadius: 6,
  },
  heroCopy: {
    width: '65%',
    gap: 9,
  },
  heroCopyExpanded: {
    width: '100%',
  },
  mutedArt: {
    opacity: 0.2,
  },
  heroDate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroDateLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.brandBlueDeep,
    flexShrink: 1,
  },
  heroTitle: {
    color: COLORS.brandNavy,
    fontSize: 34,
    lineHeight: 37,
    letterSpacing: -1.5,
    fontWeight: '800',
  },
  heroAccent: {
    color: COLORS.brandBlueDeep,
  },
  heroLeaf: {
    position: 'absolute',
    width: 290,
    height: 190,
    right: -68,
    bottom: -71,
    borderTopLeftRadius: 164,
    borderBottomRightRadius: 164,
    backgroundColor: '#B8D2FC',
    transform: [{ rotate: '-12deg' }],
  },
  heroContour: {
    position: 'absolute',
    width: 260,
    height: 159,
    right: -45,
    bottom: -61,
    borderTopLeftRadius: 148,
    borderBottomRightRadius: 148,
    borderColor: '#F3F8FF',
    borderWidth: 1,
    transform: [{ rotate: '-12deg' }],
  },
  heroHalo: {
    position: 'absolute',
    width: 111,
    height: 111,
    borderRadius: 56,
    right: 24,
    bottom: 25,
    backgroundColor: '#F4F8FF',
  },
  canShadow: {
    position: 'absolute',
    width: 94,
    height: 13,
    borderRadius: 47,
    right: 25,
    bottom: 13,
    backgroundColor: '#94B8F0',
  },
  can: {
    position: 'absolute',
    width: 80,
    height: 143,
    right: 36,
    bottom: 16,
    transform: [{ rotate: '12deg' }],
  },
  illustration: {
    height: 73,
    width: 142,
    alignItems: 'center',
    justifyContent: 'center',
  },
  illustrationLeaf: {
    position: 'absolute',
    width: 126,
    height: 56,
    backgroundColor: COLORS.sky,
    borderTopLeftRadius: 50,
    borderBottomRightRadius: 50,
    transform: [{ rotate: '-12deg' }],
  },
  illustrationLine: {
    position: 'absolute',
    width: 112,
    height: 47,
    borderTopLeftRadius: 44,
    borderBottomRightRadius: 44,
    borderWidth: 1,
    borderColor: '#B7CFFA',
    transform: [{ rotate: '-12deg' }],
  },
  codePaper: {
    height: 51,
    width: 51,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
    borderColor: '#B7CFFA',
    borderWidth: 1,
    borderRadius: 12,
    transform: [{ rotate: '10deg' }],
  },
  scanDot: {
    position: 'absolute',
    top: 43,
    left: 83,
    width: 22,
    height: 22,
    borderTopLeftRadius: 7,
    borderBottomRightRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.brandBlueDeep,
  },
  dock: {
    width: '100%',
    maxWidth: 610,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderColor: '#D6E2F5',
    borderWidth: 1,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 6,
    borderBottomRightRadius: 20,
    borderBottomLeftRadius: 6,
    padding: 5,
    gap: 7,
  },
  dockTab: {
    flex: 1,
    minHeight: 46,
    paddingVertical: 5,
    paddingHorizontal: 3,
    gap: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 14,
    borderBottomLeftRadius: 4,
  },
  dockTabSelected: {
    backgroundColor: COLORS.sky,
  },
  dockLabel: {
    color: COLORS.slate600,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  dockLabelSelected: {
    color: COLORS.brandBlueDeep,
  },
  dockScanner: {
    width: 48,
    height: 46,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 14,
    borderBottomLeftRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.brandBlueDeep,
  },
});
