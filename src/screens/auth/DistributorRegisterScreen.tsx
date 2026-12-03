import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, SafeAreaView, ActivityIndicator, Alert } from 'react-native';
import { ArrowLeft, Truck, Check } from 'lucide-react-native';
import { COLORS, SPACING, RADIUS, TYPOGRAPHY } from '../../constants/theme';
import { authApi } from '../../api/auth';
import { useAuth } from '../../context/AuthContext';
import { lookupLocality } from '../../api/pincode';
import { emailError } from '../../utils/validation';
import { AreaAutocompleteInput } from '../../components/AreaAutocompleteInput';
import { PasswordInput } from '../../components/PasswordInput';

export function DistributorRegisterScreen({ navigation }: any) {
  const { signIn } = useAuth();
  
  const [form, setForm] = useState({
    firstName: '', lastName: '', email: '', phone: '', upi: '',
    pincode: '', area: '', password: '', confirmPwd: ''
  });
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const setVal = (key: string, val: string) => setForm(p => ({ ...p, [key]: val }));
  const [areaLoading, setAreaLoading] = useState(false);
  const areaEditedRef = useRef(false);
  const lookupIdRef = useRef(0);

  const handlePincode = async (v: string) => {
    const pin = v.replace(/\D/g, '');
    setVal('pincode', pin);
    if (pin.length !== 6) return;
    const id = ++lookupIdRef.current;
    setAreaLoading(true);
    const locality = await lookupLocality(pin);
    if (id !== lookupIdRef.current) return;
    setAreaLoading(false);
    if (locality && !areaEditedRef.current) setVal('area', locality);
  };

  const handleRegister = async () => {
    if (loading) return;
    setError('');
    if (!form.firstName.trim()) return setError('Please enter your first name');
    const emailProblem = emailError(form.email);
    if (emailProblem) return setError(emailProblem);
    if (!/^\d{10}$/.test(form.phone)) return setError('Please enter a valid 10-digit mobile number');
    if (!/^\d{6}$/.test(form.pincode)) return setError('Please enter a valid 6-digit pincode');
    if (!form.area.trim()) return setError('Please enter your area / locality');
    if (!/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(form.upi.trim())) return setError('Please enter a valid Settlement UPI ID (e.g. name@okhdfcbank)');
    if (form.password.length < 6) return setError('Password must be at least 6 characters');
    if (form.password !== form.confirmPwd) return setError('Passwords do not match');

    setLoading(true);
    try {
      const res = await authApi.register({
        email: form.email.trim(),
        password: form.password,
        role: 'DISTRIBUTOR',
        upi_id: form.upi.trim(),
        fullName: `${form.firstName.trim()} ${form.lastName.trim()}`.trim(),
        phone: form.phone,
        pincode: form.pincode,
        area: form.area.trim(),
        address: `${form.area.trim()}, Chennai - ${form.pincode}`,
      });

      const login = res.data?.token ? await signIn(form.email.trim(), form.password, 'DISTRIBUTOR') : null;
      if (!login?.success) {
        // Account is saved; production accounts wait for admin approval before they can sign in.
        Alert.alert(
          'Registration submitted',
          login?.message && !/review|approv/i.test(login.message)
            ? login.message
            : 'Your distributor account has been created and is waiting for admin approval. You can sign in once it is approved.',
          [{ text: 'OK', onPress: () => navigation.goBack() }]
        );
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Registration failed');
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
        <Text style={styles.headerTitle}>Distributor Registration</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.heroSection}>
          <View style={styles.iconWrapper}>
            <Truck color={COLORS.primary} size={32} />
          </View>
          <Text style={styles.title}>Register as Distributor</Text>
          <Text style={styles.subtitle}>Join the logistics network managing local plant-to-dealer delivery flows.</Text>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.formGroup}>
          <Text style={styles.sectionTitle}>Personal Details</Text>
          <View style={styles.row}>
            <TextInput style={[styles.input, styles.flex1]} placeholder="First Name" value={form.firstName} onChangeText={v => setVal('firstName', v)} />
            <View style={{ width: SPACING.md }} />
            <TextInput style={[styles.input, styles.flex1]} placeholder="Last Name" value={form.lastName} onChangeText={v => setVal('lastName', v)} />
          </View>

          <TextInput style={styles.input} placeholder="Email Address" keyboardType="email-address" autoCapitalize="none" value={form.email} onChangeText={v => setVal('email', v)} />
          
          <TextInput style={styles.input} placeholder="Mobile Number (10 digits)" placeholderTextColor={COLORS.slate400} keyboardType="number-pad" maxLength={10} value={form.phone} onChangeText={v => setVal('phone', v.replace(/\D/g, ''))} />
        </View>

        <View style={styles.formGroup}>
          <Text style={styles.sectionTitle}>Payment Details</Text>
          <Text style={styles.helperText}>Your delivery earnings are paid to this UPI ID.</Text>
          <TextInput style={styles.input} placeholder="Settlement UPI ID (e.g. name@okhdfcbank)" placeholderTextColor={COLORS.slate400} autoCapitalize="none" autoCorrect={false} value={form.upi} onChangeText={v => setVal('upi', v)} />
        </View>

        <View style={styles.formGroup}>
          <Text style={styles.sectionTitle}>Delivery Operating Zone</Text>
          <AreaAutocompleteInput
            containerStyle={{ marginBottom: SPACING.sm }}
            value={form.area}
            placeholder={areaLoading ? 'Finding area…' : 'Area / Locality (e.g. Anna Nagar)'}
            onChangeText={v => { areaEditedRef.current = v.length > 0; setVal('area', v); }}
            onSelect={o => {
              areaEditedRef.current = true;
              lookupIdRef.current++; // cancel any pending pincode lookup
              setAreaLoading(false);
              setForm(p => ({ ...p, area: o.locality, pincode: o.pincode }));
            }}
          />
          <TextInput style={styles.input} placeholder="Pincode" placeholderTextColor={COLORS.slate400} keyboardType="number-pad" maxLength={6} value={form.pincode} onChangeText={handlePincode} />
        </View>

        <View style={styles.formGroup}>
          <Text style={styles.sectionTitle}>Security</Text>
          <PasswordInput containerStyle={{ marginBottom: SPACING.sm }} placeholder="Password" value={form.password} onChangeText={v => setVal('password', v)} />
          <PasswordInput containerStyle={{ marginBottom: SPACING.sm }} placeholder="Confirm Password" value={form.confirmPwd} onChangeText={v => setVal('confirmPwd', v)} />
        </View>

        <TouchableOpacity 
          style={styles.submitBtn} 
          onPress={handleRegister}
          disabled={loading}
        >
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Create Account & Submit</Text>}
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
  iconWrapper: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#F0FDF4', alignItems: 'center', justifyContent: 'center', marginBottom: SPACING.md },
  title: { fontSize: 24, fontWeight: 'bold', color: COLORS.slate900, marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 14, color: COLORS.slate500, textAlign: 'center', paddingHorizontal: SPACING.xl },
  
  errorBox: { backgroundColor: '#FEF2F2', padding: SPACING.md, borderRadius: RADIUS.md, marginBottom: SPACING.md, borderWidth: 1, borderColor: '#FECACA' },
  errorText: { color: '#B91C1C', fontSize: 14, fontWeight: '500' },
  
  formGroup: { marginBottom: SPACING.xl },
  sectionTitle: { fontSize: 16, fontWeight: 'bold', color: COLORS.slate900, marginBottom: SPACING.sm },
  helperText: { fontSize: 12, color: COLORS.slate500, marginBottom: SPACING.sm },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex1: { flex: 1 },
  
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.slate200, borderRadius: RADIUS.md, padding: 14, fontSize: 15, color: COLORS.slate900, marginBottom: SPACING.sm },
  
  verifyBtn: { backgroundColor: COLORS.slate200, paddingHorizontal: 16, height: 50, borderRadius: RADIUS.md, justifyContent: 'center', marginLeft: SPACING.sm, marginBottom: SPACING.sm },
  disabledBtn: { opacity: 0.5 },
  verifiedBtn: { backgroundColor: COLORS.success },
  verifyBtnText: { fontWeight: 'bold', color: COLORS.slate900, fontSize: 14 },

  submitBtn: { backgroundColor: COLORS.slate900, padding: 16, borderRadius: RADIUS.lg, alignItems: 'center', marginTop: SPACING.md },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: SPACING.xl },
  modalContent: { backgroundColor: '#fff', padding: SPACING.xl, borderRadius: RADIUS.xl, alignItems: 'center' },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: COLORS.slate900, marginBottom: 8 },
  modalSubtitle: { fontSize: 14, color: COLORS.slate500, textAlign: 'center', marginBottom: SPACING.lg },
  otpInput: { fontSize: 24, fontWeight: 'bold', letterSpacing: 8, textAlign: 'center', borderBottomWidth: 2, borderBottomColor: COLORS.primary, paddingBottom: 8, width: 150, marginBottom: SPACING.xl },
  modalBtn: { backgroundColor: COLORS.primary, padding: 14, borderRadius: RADIUS.md, width: '100%', alignItems: 'center', marginBottom: 12 },
  modalBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  modalCloseBtn: { padding: 12 },
  modalCloseText: { color: COLORS.slate500, fontWeight: '600' },
});
