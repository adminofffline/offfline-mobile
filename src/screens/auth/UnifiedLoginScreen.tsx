import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Factory,
  Lock,
  Mail,
  Truck,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { COLORS } from '../../constants/theme';
import { FadeInView } from '../../components/common/FadeInView';
import { NativePressable } from '../../components/common/NativePressable';
import { OffflineBrandWordmark } from '../../components/common/OffflineBrandWordmark';

const WATER_CAN = require('../../../assets/branding/hero-water-can.webp');
const PORTAL_BACKGROUND = '#EEF4FF';

const OPERATOR_ROLES = [
  { id: 'WATER_PLANT', label: 'Water plant', icon: Factory, register: 'WaterPlantRegister' },
  { id: 'DISTRIBUTOR', label: 'Distributor', icon: Truck, register: 'DistributorRegister' },
] as const;

function OperatorPortalHero({ wide, largeText }: { wide: boolean; largeText: boolean }) {
  return (
    <FadeInView style={[styles.hero, wide && styles.heroWide]}>
      <View
        style={[StyleSheet.absoluteFill, largeText && styles.heroArtMuted]}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <View style={[styles.heroLeaf, wide && styles.heroLeafWide]} />
        <View style={[styles.heroOrbit, wide && styles.heroOrbitWide]} />
        <View style={[styles.heroHalo, wide && styles.heroHaloWide]} />
        <View style={[styles.heroGround, wide && styles.heroGroundWide]} />
        <Image
          source={WATER_CAN}
          resizeMode="contain"
          style={[styles.heroCan, wide && styles.heroCanWide]}
          fadeDuration={0}
        />
      </View>
      <View style={[styles.heroCopy, largeText && styles.heroCopyExpanded]}>
        <OffflineBrandWordmark size="lg" />
        <Text accessibilityRole="header" style={styles.heroTitle}>
          Operator{'\n'}<Text style={styles.heroTitleAccent}>portal.</Text>
        </Text>
      </View>
    </FadeInView>
  );
}

interface UnifiedLoginScreenProps {
  navigation: any;
}

export const UnifiedLoginScreen: React.FC<UnifiedLoginScreenProps> = ({ navigation }) => {
  const { signIn } = useAuth();
  const { width, height, fontScale } = useWindowDimensions();
  const wide = width >= 760 && height >= 520 && fontScale <= 1.3;
  const passwordInput = useRef<TextInput>(null);

  const [selectedRole, setSelectedRole] = useState<(typeof OPERATOR_ROLES)[number]>(OPERATOR_ROLES[0]);
  const [phoneOrEmail, setPhoneOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'username' | 'password' | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleLogin = async () => {
    if (isLoading) return;
    if (!phoneOrEmail.trim() || !password) {
      setErrorMessage('Enter your email or mobile number and password.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await signIn(phoneOrEmail, password, selectedRole.id);
      if (!res.success) {
        setErrorMessage(res.message || 'Login failed. Please check your credentials.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={PORTAL_BACKGROUND} />
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.layout, wide && styles.layoutWide]}>
            <OperatorPortalHero wide={wide} largeText={fontScale > 1.25} />

            <FadeInView style={[styles.card, wide && styles.cardWide]} delay={60}>
              <Text accessibilityRole="header" style={styles.cardHeading}>Sign in</Text>

              {errorMessage && (
                <View style={styles.errorBanner} accessibilityRole="alert" accessibilityLiveRegion="polite">
                  <AlertCircle size={16} color={COLORS.errorText} />
                  <Text style={styles.errorBannerText}>{errorMessage}</Text>
                </View>
              )}

              <View style={styles.inputGroup}>
                <Text style={styles.fieldLabel}>Account type</Text>
                <View style={[styles.roleRow, fontScale > 1.3 && styles.roleColumn]}>
                  {OPERATOR_ROLES.map((role) => {
                    const Icon = role.icon;
                    const selected = selectedRole.id === role.id;
                    return (
                      <NativePressable
                        key={role.id}
                        accessibilityRole="radio"
                        accessibilityLabel={role.label}
                        accessibilityState={{ checked: selected }}
                        style={[
                          styles.roleTile,
                          fontScale <= 1.3 && styles.roleTileInline,
                          selected && styles.roleTileSelected,
                        ]}
                        onPress={() => {
                          setSelectedRole(role);
                          setErrorMessage(null);
                        }}
                        haptic="selection"
                        hitSlop={0}
                        scaleActive={0.98}
                      >
                        <Icon size={17} color={selected ? COLORS.brandBlueDeep : COLORS.slate600} />
                        <Text style={[styles.roleLabel, selected && styles.roleLabelSelected]}>
                          {role.label}
                        </Text>
                        <View style={[styles.roleIndicator, selected && styles.roleIndicatorSelected]}>
                          {selected && <Check size={11} strokeWidth={3} color={COLORS.white} />}
                        </View>
                      </NativePressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.fieldLabel}>Email or phone</Text>
                <View style={[styles.inputWrapper, focusedField === 'username' && styles.inputFocused]}>
                  <Mail size={18} color={COLORS.slate600} />
                  <TextInput
                    accessibilityLabel="Email or phone"
                    style={styles.textInput}
                    placeholder="Email or mobile number"
                    placeholderTextColor={COLORS.slate500}
                    value={phoneOrEmail}
                    onChangeText={setPhoneOrEmail}
                    onFocus={() => setFocusedField('username')}
                    onBlur={() => setFocusedField(null)}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="username"
                    keyboardType="email-address"
                    returnKeyType="next"
                    onSubmitEditing={() => passwordInput.current?.focus()}
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <View style={styles.passwordLabelRow}>
                  <Text style={styles.fieldLabel}>Password</Text>
                  <NativePressable accessibilityRole="link" onPress={() => navigation.navigate('ForgotPassword')}>
                    <Text style={styles.linkText}>Forgot password?</Text>
                  </NativePressable>
                </View>
                <View style={[styles.inputWrapper, focusedField === 'password' && styles.inputFocused]}>
                  <Lock size={18} color={COLORS.slate600} />
                  <TextInput
                    ref={passwordInput}
                    accessibilityLabel="Password"
                    style={styles.textInput}
                    placeholder="Enter your password"
                    placeholderTextColor={COLORS.slate500}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="password"
                    value={password}
                    onChangeText={setPassword}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(null)}
                    returnKeyType="go"
                    onSubmitEditing={handleLogin}
                  />
                  <NativePressable
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    style={styles.eyeButton}
                    onPress={() => setShowPassword((visible) => !visible)}
                    hitSlop={0}
                  >
                    {showPassword ? (
                      <EyeOff size={18} color={COLORS.slate600} />
                    ) : (
                      <Eye size={18} color={COLORS.slate600} />
                    )}
                  </NativePressable>
                </View>
              </View>

              <NativePressable
                accessibilityRole="button"
                accessibilityLabel={isLoading ? 'Signing in' : 'Sign in'}
                accessibilityState={{ busy: isLoading }}
                style={styles.signInButton}
                disabled={isLoading}
                onPress={handleLogin}
              >
                <Text style={styles.signInText}>{isLoading ? 'Signing in…' : 'Sign in'}</Text>
                <View style={styles.signInIcon}>
                  {isLoading ? (
                    <ActivityIndicator size="small" color={COLORS.white} />
                  ) : (
                    <ArrowRight size={20} color={COLORS.white} />
                  )}
                </View>
              </NativePressable>

              <View style={styles.registerPrompt}>
                <Text style={styles.registerPromptText}>New to Offfline?</Text>
                <NativePressable
                  accessibilityRole="link"
                  onPress={() => navigation.navigate(selectedRole.register)}
                >
                  <Text style={styles.linkText}>
                    {selectedRole.id === 'WATER_PLANT' ? 'Register a water plant' : 'Register as a distributor'}
                  </Text>
                </NativePressable>
              </View>
            </FadeInView>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: PORTAL_BACKGROUND,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  layout: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 480,
    gap: 12,
  },
  layoutWide: {
    maxWidth: 920,
    flexDirection: 'row',
    gap: 16,
  },
  hero: {
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'center',
    minHeight: 194,
    padding: 22,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 6,
    borderBottomRightRadius: 28,
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: '#CBDDFB',
    backgroundColor: '#DFEBFF',
  },
  heroWide: {
    flex: 1,
    justifyContent: 'flex-start',
    padding: 28,
  },
  heroCopy: {
    width: '66%',
    gap: 19,
  },
  heroCopyExpanded: {
    width: '100%',
  },
  heroArtMuted: {
    opacity: 0.24,
  },
  heroTitle: {
    color: COLORS.brandNavy,
    fontSize: 37,
    fontWeight: '800',
    letterSpacing: -1.8,
    lineHeight: 40,
  },
  heroTitleAccent: {
    color: COLORS.brandBlueDeep,
  },
  heroLeaf: {
    position: 'absolute',
    width: 290,
    height: 222,
    right: -82,
    bottom: -85,
    borderTopLeftRadius: 176,
    borderBottomRightRadius: 176,
    backgroundColor: '#B8D2FC',
    transform: [{ rotate: '-13deg' }],
  },
  heroOrbit: {
    position: 'absolute',
    width: 260,
    height: 196,
    right: -59,
    bottom: -74,
    borderTopLeftRadius: 156,
    borderBottomRightRadius: 156,
    borderWidth: 1,
    borderColor: '#F3F8FF',
    transform: [{ rotate: '-13deg' }],
  },
  heroHalo: {
    position: 'absolute',
    width: 116,
    height: 116,
    borderRadius: 58,
    right: 21,
    bottom: 39,
    backgroundColor: '#F4F8FF',
  },
  heroGround: {
    position: 'absolute',
    width: 104,
    height: 16,
    borderRadius: 52,
    right: 20,
    bottom: 17,
    backgroundColor: '#94B8F0',
  },
  heroCan: {
    position: 'absolute',
    width: 94,
    height: 166,
    right: 27,
    bottom: 20,
    transform: [{ rotate: '12deg' }],
  },
  heroLeafWide: {
    width: 510,
    height: 328,
    right: -128,
    bottom: -97,
    borderTopLeftRadius: 256,
    borderBottomRightRadius: 256,
  },
  heroOrbitWide: {
    width: 450,
    height: 290,
    right: -99,
    bottom: -81,
    borderTopLeftRadius: 230,
    borderBottomRightRadius: 230,
  },
  heroHaloWide: {
    width: 172,
    height: 172,
    borderRadius: 86,
    right: 44,
    bottom: 75,
  },
  heroGroundWide: {
    width: 160,
    height: 22,
    right: 47,
    bottom: 34,
  },
  heroCanWide: {
    width: 145,
    height: 256,
    right: 56,
    bottom: 39,
  },
  card: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 6,
    borderBottomRightRadius: 28,
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: '#D6E2F5',
    padding: 19,
    gap: 14,
  },
  cardWide: {
    flex: 1.15,
    padding: 26,
  },
  cardHeading: {
    color: COLORS.brandNavy,
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.9,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.errorBorder,
    borderRadius: 8,
    padding: 10,
    gap: 8,
  },
  errorBannerText: {
    color: COLORS.errorText,
    flex: 1,
    fontSize: 13,
  },
  inputGroup: {
    gap: 7,
  },
  fieldLabel: {
    color: COLORS.brandNavy,
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  roleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  roleColumn: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  roleTile: {
    minHeight: 49,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 8,
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 10,
  },
  roleTileInline: {
    flex: 1,
  },
  roleTileSelected: {
    backgroundColor: COLORS.sky,
    borderColor: '#85AEF9',
  },
  roleLabel: {
    color: COLORS.slate700,
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  roleLabelSelected: {
    color: COLORS.brandBlueDeep,
  },
  roleIndicator: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.slate500,
    justifyContent: 'center',
    alignItems: 'center',
  },
  roleIndicatorSelected: {
    backgroundColor: COLORS.brandBlueDeep,
    borderColor: COLORS.brandBlueDeep,
  },
  passwordLabelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 8,
    rowGap: 4,
  },
  linkText: {
    color: COLORS.brandBlueDeep,
    fontSize: 13,
    fontWeight: '700',
  },
  inputWrapper: {
    minHeight: 51,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 12,
    paddingRight: 4,
    backgroundColor: COLORS.slate50,
    borderColor: COLORS.line,
    borderWidth: 1,
    borderRadius: 10,
  },
  inputFocused: {
    borderColor: COLORS.brandBlue,
    backgroundColor: PORTAL_BACKGROUND,
  },
  textInput: {
    flex: 1,
    color: COLORS.brandNavy,
    fontSize: 15,
    paddingVertical: 12,
    paddingHorizontal: 0,
  },
  eyeButton: {
    width: 44,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signInButton: {
    minHeight: 53,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: COLORS.brandBlueDeep,
    borderTopLeftRadius: 17,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 17,
    borderBottomLeftRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  signInText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '800',
    flexShrink: 1,
  },
  signInIcon: {
    width: 34,
    height: 34,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 10,
    borderBottomLeftRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.17)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  registerPrompt: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    columnGap: 6,
    rowGap: 4,
    borderTopWidth: 1,
    borderColor: COLORS.line,
    paddingTop: 14,
  },
  registerPromptText: {
    color: COLORS.slate600,
    fontSize: 13,
  },
});

export default UnifiedLoginScreen;
