import React from 'react';
import { View, Text, StyleSheet, SafeAreaView, Linking } from 'react-native';
import {
  AlertTriangle,
  Lock,
  ShieldAlert,
  FileQuestion,
  Clock,
  RefreshCw,
  WifiOff,
  ServerCrash,
  ArrowLeft,
  Home,
  LogIn,
  LifeBuoy,
  FileWarning,
} from 'lucide-react-native';
import { COLORS, SPACING, RADIUS, TYPOGRAPHY } from '../../constants/theme';
import { NativePressable } from './NativePressable';

export type ErrorScreenKind =
  | 400
  | 401
  | 403
  | 404
  | 408
  | 409
  | 413
  | 422
  | 429
  | 500
  | 502
  | 503
  | 504
  | 'NETWORK'
  | 'CRASH';

interface ErrorScreenConfig {
  title: string;
  description: string;
  icon: 'warning' | 'auth' | 'forbidden' | 'notfound' | 'timeout' | 'conflict' | 'file' | 'network' | 'server';
  showRetry: boolean;
  showGoBack: boolean;
  showDashboard: boolean;
  showSignIn: boolean;
  showSupport: boolean;
}

const ERROR_CONFIGS: Record<string, ErrorScreenConfig> = {
  '400': {
    title: 'Invalid Request',
    description: 'The request could not be processed. Please review your details and try again.',
    icon: 'warning',
    showRetry: true,
    showGoBack: true,
    showDashboard: false,
    showSignIn: false,
    showSupport: false,
  },
  '401': {
    title: 'Session Expired',
    description: 'Your authentication session has expired. Please sign in again to continue.',
    icon: 'auth',
    showRetry: false,
    showGoBack: false,
    showDashboard: false,
    showSignIn: true,
    showSupport: false,
  },
  '403': {
    title: 'Access Denied',
    description: 'You do not have permission to view this screen or perform this action.',
    icon: 'forbidden',
    showRetry: false,
    showGoBack: true,
    showDashboard: true,
    showSignIn: false,
    showSupport: false,
  },
  '404': {
    title: 'Page Not Found',
    description: 'The screen or record you requested could not be found or is no longer available.',
    icon: 'notfound',
    showRetry: false,
    showGoBack: true,
    showDashboard: true,
    showSignIn: false,
    showSupport: false,
  },
  '408': {
    title: 'Request Timed Out',
    description: 'The server took too long to respond. Please check your connection and try again.',
    icon: 'timeout',
    showRetry: true,
    showGoBack: true,
    showDashboard: false,
    showSignIn: false,
    showSupport: false,
  },
  '409': {
    title: 'Data Out of Date',
    description: 'This record was updated elsewhere. Refresh to load the latest state before continuing.',
    icon: 'conflict',
    showRetry: true,
    showGoBack: true,
    showDashboard: false,
    showSignIn: false,
    showSupport: false,
  },
  '413': {
    title: 'File Too Large',
    description: 'The selected file exceeds the maximum upload size. Choose a smaller file and retry.',
    icon: 'file',
    showRetry: false,
    showGoBack: true,
    showDashboard: false,
    showSignIn: false,
    showSupport: false,
  },
  '422': {
    title: 'Validation Failed',
    description: 'Some required fields are invalid or incomplete. Please go back and review your input.',
    icon: 'warning',
    showRetry: false,
    showGoBack: true,
    showDashboard: false,
    showSignIn: false,
    showSupport: false,
  },
  '429': {
    title: 'Too Many Requests',
    description: 'You have made several requests in a short period. Please wait a moment and try again.',
    icon: 'timeout',
    showRetry: true,
    showGoBack: true,
    showDashboard: false,
    showSignIn: false,
    showSupport: false,
  },
  '500': {
    title: 'Server Error',
    description: 'An unexpected error occurred on our server. Your data is safe—please try again shortly.',
    icon: 'server',
    showRetry: true,
    showGoBack: false,
    showDashboard: true,
    showSignIn: false,
    showSupport: true,
  },
  '502': {
    title: 'Gateway Unavailable',
    description: 'We are having trouble reaching the service gateway. Please try again in a moment.',
    icon: 'server',
    showRetry: true,
    showGoBack: false,
    showDashboard: true,
    showSignIn: false,
    showSupport: false,
  },
  '503': {
    title: 'Service Unavailable',
    description: 'The service is temporarily undergoing maintenance. Please check back shortly.',
    icon: 'server',
    showRetry: true,
    showGoBack: false,
    showDashboard: false,
    showSignIn: false,
    showSupport: true,
  },
  '504': {
    title: 'Gateway Timeout',
    description: 'The service did not respond in time. Please try again.',
    icon: 'timeout',
    showRetry: true,
    showGoBack: true,
    showDashboard: false,
    showSignIn: false,
    showSupport: false,
  },
  NETWORK: {
    title: 'No Internet Connection',
    description: 'Please check your Wi-Fi or mobile data connection and try again.',
    icon: 'network',
    showRetry: true,
    showGoBack: false,
    showDashboard: false,
    showSignIn: false,
    showSupport: false,
  },
  CRASH: {
    title: 'Something Went Wrong',
    description: 'An unexpected display error interrupted this screen. Your saved data is safe.',
    icon: 'warning',
    showRetry: true,
    showGoBack: false,
    showDashboard: true,
    showSignIn: false,
    showSupport: true,
  },
};

export interface ErrorScreenProps {
  status?: ErrorScreenKind;
  title?: string;
  message?: string;
  correlationId?: string;
  onRetry?: () => void;
  onGoBack?: () => void;
  onReturnDashboard?: () => void;
  onSignIn?: () => void;
  onContactSupport?: () => void;
}

function renderIcon(kind: ErrorScreenConfig['icon']) {
  const size = 32;
  switch (kind) {
    case 'auth':
      return <Lock size={size} color={COLORS.info} />;
    case 'forbidden':
      return <ShieldAlert size={size} color={COLORS.warning} />;
    case 'notfound':
      return <FileQuestion size={size} color={COLORS.info} />;
    case 'timeout':
      return <Clock size={size} color={COLORS.warning} />;
    case 'conflict':
      return <RefreshCw size={size} color={COLORS.info} />;
    case 'file':
      return <FileWarning size={size} color={COLORS.warning} />;
    case 'network':
      return <WifiOff size={size} color={COLORS.slate600} />;
    case 'server':
      return <ServerCrash size={size} color={COLORS.info} />;
    default:
      return <AlertTriangle size={size} color={COLORS.warning} />;
  }
}

export const ErrorScreen: React.FC<ErrorScreenProps> = ({
  status = 'CRASH',
  title,
  message,
  correlationId,
  onRetry,
  onGoBack,
  onReturnDashboard,
  onSignIn,
  onContactSupport,
}) => {
  const cfg = ERROR_CONFIGS[String(status)] || ERROR_CONFIGS.CRASH;

  const handleSupport = () => {
    if (onContactSupport) {
      onContactSupport();
      return;
    }
    Linking.openURL('mailto:support@offfline.in?subject=Offfline%20Mobile%20Support').catch(() => {});
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container} accessibilityRole="alert">
        <View style={styles.card}>
          <View style={styles.iconCircle}>{renderIcon(cfg.icon)}</View>
          {typeof status === 'number' ? (
            <Text style={styles.codeBadge}>ERROR {status}</Text>
          ) : null}
          <Text style={styles.title}>{title || cfg.title}</Text>
          <Text style={styles.description}>{message || cfg.description}</Text>

          {correlationId ? (
            <Text style={styles.refText}>Ref: {correlationId}</Text>
          ) : null}

          <View style={styles.actions}>
            {cfg.showRetry && onRetry ? (
              <NativePressable
                style={styles.primaryBtn}
                onPress={onRetry}
                accessibilityRole="button"
                accessibilityLabel="Try Again"
              >
                <RefreshCw size={16} color={COLORS.white} />
                <Text style={styles.primaryBtnText}>Try Again</Text>
              </NativePressable>
            ) : null}

            {cfg.showSignIn && onSignIn ? (
              <NativePressable
                style={styles.primaryBtn}
                onPress={onSignIn}
                accessibilityRole="button"
                accessibilityLabel="Sign In Again"
              >
                <LogIn size={16} color={COLORS.white} />
                <Text style={styles.primaryBtnText}>Sign In Again</Text>
              </NativePressable>
            ) : null}

            {cfg.showDashboard && onReturnDashboard ? (
              <NativePressable
                style={cfg.showRetry && onRetry ? styles.secondaryBtn : styles.primaryBtn}
                onPress={onReturnDashboard}
                accessibilityRole="button"
                accessibilityLabel="Return to Dashboard"
              >
                <Home size={16} color={cfg.showRetry && onRetry ? COLORS.slate800 : COLORS.white} />
                <Text style={cfg.showRetry && onRetry ? styles.secondaryBtnText : styles.primaryBtnText}>
                  Return to Dashboard
                </Text>
              </NativePressable>
            ) : null}

            {cfg.showGoBack && onGoBack ? (
              <NativePressable
                style={styles.secondaryBtn}
                onPress={onGoBack}
                accessibilityRole="button"
                accessibilityLabel="Go Back"
              >
                <ArrowLeft size={16} color={COLORS.slate800} />
                <Text style={styles.secondaryBtnText}>Go Back</Text>
              </NativePressable>
            ) : null}

            {cfg.showSupport ? (
              <NativePressable
                style={styles.ghostBtn}
                onPress={handleSupport}
                accessibilityRole="button"
                accessibilityLabel="Contact Support"
              >
                <LifeBuoy size={15} color={COLORS.info} />
                <Text style={styles.ghostBtnText}>Contact Support</Text>
              </NativePressable>
            ) : null}
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.xl,
    padding: SPACING.xxl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.infoBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  codeBadge: {
    ...TYPOGRAPHY.xs,
    fontWeight: '700',
    color: COLORS.infoText,
    letterSpacing: 0.8,
    marginBottom: SPACING.xs,
  },
  title: {
    ...TYPOGRAPHY.lg,
    fontWeight: '800',
    color: COLORS.slate900,
    textAlign: 'center',
  },
  description: {
    ...TYPOGRAPHY.base,
    color: COLORS.slate600,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: SPACING.sm,
  },
  refText: {
    ...TYPOGRAPHY.xs,
    color: COLORS.slate400,
    marginTop: SPACING.sm,
  },
  actions: {
    width: '100%',
    gap: SPACING.sm,
    marginTop: SPACING.xl,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.info,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
    paddingHorizontal: SPACING.lg,
    minHeight: 46,
  },
  primaryBtnText: {
    ...TYPOGRAPHY.base,
    fontWeight: '700',
    color: COLORS.white,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.slate100,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    paddingHorizontal: SPACING.lg,
    minHeight: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  secondaryBtnText: {
    ...TYPOGRAPHY.base,
    fontWeight: '700',
    color: COLORS.slate800,
  },
  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingVertical: 10,
    minHeight: 40,
  },
  ghostBtnText: {
    ...TYPOGRAPHY.sm,
    fontWeight: '700',
    color: COLORS.info,
  },
});

export default ErrorScreen;
