import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, SafeAreaView, ActivityIndicator, TextInputProps, Alert } from 'react-native';
import { ArrowLeft, Factory } from 'lucide-react-native';
import { COLORS, SPACING, RADIUS } from '../../constants/theme';
import { authApi } from '../../api/auth';
import { useAuth } from '../../context/AuthContext';
import { lookupLocality } from '../../api/pincode';
import { CONFIG } from '../../constants/config';
import { emailError, passwordError } from '../../utils/validation';
import { AreaAutocompleteInput } from '../../components/AreaAutocompleteInput';
import { PasswordInput } from '../../components/PasswordInput';
import { normalizeApiError } from '../../utils/apiError';


function Field({ label, ...props }: { label: string } & TextInputProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={styles.input} placeholderTextColor={COLORS.slate400} {...props} />
    </View>
  );
}

export function WaterPlantRegisterScreen({ navigation }: any) {
  const { signIn } = useAuth();

  const [form, setForm] = useState({
    name: '', phone: '', plantName: '', pincode: '', area: '', email: '', password: '', confirmPwd: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const setVal = (key: keyof typeof form, val: string) => setForm(p => ({ ...p, [key]: val }));

  const areaEditedRef = useRef(false);
  const lookupIdRef = useRef(0);

  // Fill Area / Locality from the pincode unless the user typed their own area
  const handlePincode = async (v: string) => {
    const pin = v.replace(/\D/g, '');
    setVal('pincode', pin);
    if (pin.length !== 6) return;
    const id = ++lookupIdRef.current;
    const locality = await lookupLocality(pin);
    if (id !== lookupIdRef.current) return;
    if (locality && !areaEditedRef.current) setVal('area', locality);
  };

  const handleRegister = async () => {
    if (loading) return;
    setError('');
    if (!form.name.trim()) return setError('Please enter your name');
    if (!/^\d{10}$/.test(form.phone)) return setError('Please enter a valid 10-digit mobile number');
    if (!form.plantName.trim()) return setError('Please enter your water plant name');
    if (!form.area.trim()) return setError('Please enter your area / locality');
    if (!/^\d{6}$/.test(form.pincode)) return setError('Please enter a valid 6-digit pincode');
    const emailProblem = emailError(form.email);
    if (emailProblem) return setError(emailProblem);
    const pwdProblem = passwordError(form.password);
    if (pwdProblem) return setError(pwdProblem);
    if (form.password !== form.confirmPwd) return setError('Passwords do not match');

    setLoading(true);
    try {
      const email = form.email.trim();
      const res = await authApi.register({
        role: 'WATER_PLANT',
        fullName: form.name.trim(),
        phone: form.phone,
        plantName: form.plantName.trim(),
        pincode: form.pincode,
        area: form.area.trim(),
        address: `${form.area.trim()} - ${form.pincode}`,
        email,
        password: form.password,
      } as any);

      const login = res.data?.token ? await signIn(email, form.password, 'WATER_PLANT') : null;
      if (!login?.success) {
        // Account is saved; production accounts wait for admin approval before they can sign in.
        Alert.alert(
          'Registration submitted',
          login?.message && !/review|approv/i.test(login.message)
            ? login.message
            : 'Your plant account has been created and is waiting for admin approval. You can sign in once it is approved.',
          [{ text: 'OK', onPress: () => navigation.goBack() }]
        );
      }
    } catch (err: any) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <ArrowLeft color={COLORS.slate900} size={24} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Water Plant Registration</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.heroSection}>
          <View style={styles.iconWrapper}>
            <Factory color={COLORS.primary} size={32} />
          </View>
          <Text style={styles.title}>Register your Water Plant</Text>
          <Text style={styles.subtitle}>Join the network of certified drinking water manufacturers.</Text>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Field label="Name" placeholder="Your full name" value={form.name} onChangeText={v => setVal('name', v)} autoCapitalize="words" />
        <Field label="Mobile Number" placeholder="10-digit mobile number" keyboardType="number-pad" maxLength={10} value={form.phone} onChangeText={v => setVal('phone', v.replace(/\D/g, ''))} />
        <Field label="Water Plant Name" placeholder="e.g. Pure Springs Aqua" value={form.plantName} onChangeText={v => setVal('plantName', v)} autoCapitalize="words" />
        <View style={styles.field}>
          <Text style={styles.label}>Area / Locality</Text>
          <AreaAutocompleteInput
            value={form.area}
            onChangeText={v => { areaEditedRef.current = v.length > 0; setVal('area', v); }}
            onSelect={o => {
              areaEditedRef.current = true;
              lookupIdRef.current++; // cancel any pending pincode lookup
              setForm(p => ({ ...p, area: o.locality, pincode: o.pincode }));
            }}
          />
        </View>
        <Field label="Pincode" placeholder="6-digit pincode" keyboardType="number-pad" maxLength={6} value={form.pincode} onChangeText={handlePincode} />
        <Field label="Business Email / Email" placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} value={form.email} onChangeText={v => setVal('email', v)} />
        <View style={styles.field}>
          <Text style={styles.label}>Account Password</Text>
          <PasswordInput
            placeholder={CONFIG.VALIDATION_RULES?.minPasswordLength ? `Minimum ${CONFIG.VALIDATION_RULES.minPasswordLength} characters` : 'Enter password'}
            value={form.password}
            onChangeText={v => setVal('password', v)}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Confirm Password</Text>
          <PasswordInput placeholder="Re-enter password" value={form.confirmPwd} onChangeText={v => setVal('confirmPwd', v)} />
        </View>

        <TouchableOpacity style={styles.submitBtn} onPress={handleRegister} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Create Account</Text>}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: COLORS.slate200 },
  backBtn: { padding: 8, marginLeft: -8 },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: COLORS.slate900 },
  scrollContent: { padding: SPACING.lg, paddingBottom: 60 },

  heroSection: { alignItems: 'center', marginBottom: SPACING.xl },
  iconWrapper: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#ECFEFF', alignItems: 'center', justifyContent: 'center', marginBottom: SPACING.md },
  title: { fontSize: 24, fontWeight: 'bold', color: COLORS.slate900, marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 14, color: COLORS.slate500, textAlign: 'center', paddingHorizontal: SPACING.xl },

  errorBox: { backgroundColor: '#FEF2F2', padding: SPACING.md, borderRadius: RADIUS.md, marginBottom: SPACING.md, borderWidth: 1, borderColor: '#FECACA' },
  errorText: { color: '#B91C1C', fontSize: 14, fontWeight: '500' },

  field: { marginBottom: SPACING.md },
  label: { fontSize: 13, fontWeight: '600', color: COLORS.slate900, marginBottom: 6 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.slate200, borderRadius: RADIUS.md, padding: 14, fontSize: 15, color: COLORS.slate900 },

  submitBtn: { backgroundColor: COLORS.slate900, padding: 16, borderRadius: RADIUS.lg, alignItems: 'center', marginTop: SPACING.md },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});
