export const COLORS = {
  // Brand & Neutrals (offfline.in Palette)
  primary: '#0A1631',           // Night Navy (Main Primary)
  primaryDark: '#070F24',       // Deep Night / Dark Elements
  white: '#FFFFFF',
  black: '#000000',
  background: '#F7F9FC',        // Paper
  cardBackground: '#FFFFFF',
  darkCardBackground: '#0F1F45',// Panel (cards on navy)

  // Offfline blue system (shared with the web portal)
  brandBlue: '#1D64F2',         // Primary action blue
  brandBlueDeep: '#1D4ED8',     // Blue text / lines on paper
  brandBlueSoft: '#4C8DFF',     // Band blue: accents on navy
  sky: '#E8F0FE',               // Quiet fills, chips
  ink: '#0B1220',               // Reading text
  line: '#DFE6F1',              // Hairlines

  // offfline.in Signature Tokens
  brandNavy: '#0A1631',         // Night Navy
  brandSand: '#4C8DFF',         // Band Blue (legacy name)
  brandGold: '#4C8DFF',         // Band Blue (legacy name)
  brandIvory: '#E8F0FE',        // Sky
  brandGray: '#8C9AB3',         // Mist
  brandSlate: '#0F1F45',        // Panel
  brandBorder: '#1E3566',       // Panel Border
  brandEmerald: '#056B4A',      // Luxury Emerald Green

  // Slate & Grayscale
  slate50: '#F7F9FC',
  slate100: '#EEF3FB',
  slate200: '#E2E8F0',
  slate300: '#CBD5E1',
  slate400: '#94A3B8',
  slate500: '#64748B',
  slate600: '#475569',
  slate700: '#334155',
  slate800: '#0F1F45',
  slate900: '#0A1631',
  slate950: '#070F24',

  // Water Plant Facility Theme (Luxury Emerald & Midnight Navy)
  waterPlantAccent: '#056B4A',
  waterPlantAccentDark: '#034D35',
  waterPlantBg: '#ECF7F2',
  waterPlantBorder: '#A7F3D0',
  waterPlantText: '#044E35',

  // Distributor Hub Theme (Midnight Navy & Warm Sand)
  distributorAccent: '#0A1631',
  distributorAccentDark: '#070F24',
  distributorBg: '#F7F9FC',
  distributorBorder: '#DFE6F1',
  distributorText: '#0A1631',
  distributorGold: '#4C8DFF',

  // Status & Telemetry
  success: '#056B4A',
  successBg: '#ECF7F2',
  successBorder: '#A7F3D0',
  successText: '#044E35',

  warning: '#D97706',
  warningBg: '#FFFBEB',
  warningBorder: '#FDE68A',
  warningText: '#B45309',

  error: '#EF4444',
  errorBg: '#FEF2F2',
  errorBorder: '#FECACA',
  errorText: '#B91C1C',

  info: '#0284C7',
  infoBg: '#F0F9FF',
  infoBorder: '#BAE6FD',
  infoText: '#0369A1',
  cyan: '#06B6D4',

  // Border & Dividers
  border: '#E2E8F0',
  borderLight: '#F1F5F9',
  borderDark: '#1E3566',
  divider: '#F1F5F9',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  full: 9999,
};

export const TYPOGRAPHY = {
  xs: { fontSize: 10, lineHeight: 14 },
  sm: { fontSize: 12, lineHeight: 16 },
  base: { fontSize: 14, lineHeight: 20 },
  md: { fontSize: 16, lineHeight: 24 },
  lg: { fontSize: 18, lineHeight: 26 },
  xl: { fontSize: 20, lineHeight: 28 },
  xxl: { fontSize: 24, lineHeight: 32 },
  xxxl: { fontSize: 28, lineHeight: 36 },
};

export const SHADOWS = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  sm: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  md: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  lg: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
  },
};

/** Shared motion language: one easing family and a few durations so every transition feels alike. */
export const MOTION = {
  fast: 140,
  base: 220,
  slow: 360,
  stagger: 55,
  enterOffset: 10,
};

export default { COLORS, SPACING, RADIUS, TYPOGRAPHY, SHADOWS, MOTION };
