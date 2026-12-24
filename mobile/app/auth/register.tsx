import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import { apiClient } from '../../src/api/client';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';

export default function RegisterScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { setSession } = useAuth();

  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [otpPhone, setOtpPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    if (!name.trim() || !phone.trim() || !email.trim() || password.length < 8) {
      Alert.alert('Validation', 'Fill all fields and use at least 8 characters for password.');
      return;
    }
    if (password !== passwordConfirmation) {
      Alert.alert('Mismatch', 'Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const { data } = await apiClient.post('/auth/register', {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim().toLowerCase(),
        password,
        password_confirmation: passwordConfirmation,
      });
      if (data?.requires_otp) {
        setOtpPhone(data.phone || phone.trim());
        setStep('otp');
        Alert.alert('OTP Sent', data.message || 'Check your SMS for the 6-digit OTP.');
      } else if (data?.token && data?.user) {
        await setSession(data.token, data.user);
        router.replace('/(tabs)');
      }
    } catch (err: any) {
      Alert.alert('Registration Failed', err.response?.data?.message || 'Could not register.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp.trim().length < 4) return;
    setLoading(true);
    try {
      const { data } = await apiClient.post('/auth/otp/verify', {
        phone: otpPhone,
        otp: otp.trim(),
      });
      if (data?.token && data?.user) {
        await setSession(data.token, data.user);
        router.replace('/(tabs)');
      }
    } catch (err: any) {
      Alert.alert('Invalid OTP', err.response?.data?.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={[styles.wrap, { backgroundColor: colors.bg }]} contentContainerStyle={styles.content}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {step === 'form' ? (
          <>
            <Text style={[styles.title, { color: colors.text }]}>Create Student Account</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Full Name"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
            />
            <TextInput
              value={phone}
              onChangeText={setPhone}
              placeholder="Mobile Number (01XXXXXXXXX)"
              placeholderTextColor={colors.textMuted}
              keyboardType="phone-pad"
              style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
            />
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email Address"
              placeholderTextColor={colors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
            />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Password (min 8 chars)"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
            />
            <TextInput
              value={passwordConfirmation}
              onChangeText={setPasswordConfirmation}
              placeholder="Confirm Password"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
            />
            <TouchableOpacity
              disabled={loading}
              onPress={handleRegister}
              style={[styles.btn, { backgroundColor: colors.primary }]}
            >
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Register</Text>}
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={[styles.title, { color: colors.text }]}>Verify Phone OTP</Text>
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>
              Enter the 6-digit OTP sent to {otpPhone}
            </Text>
            <TextInput
              value={otp}
              onChangeText={setOtp}
              placeholder="6-digit OTP"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              maxLength={6}
              style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border, textAlign: 'center', fontSize: 20, letterSpacing: 6 }]}
            />
            <TouchableOpacity
              disabled={loading}
              onPress={handleVerifyOtp}
              style={[styles.btn, { backgroundColor: colors.emerald }]}
            >
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Verify & Continue</Text>}
            </TouchableOpacity>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  content: { padding: 18, justifyContent: 'center', flexGrow: 1 },
  card: { borderRadius: 22, borderWidth: 1, padding: 20, gap: 12 },
  title: { fontSize: 21, fontWeight: '900', marginBottom: 4 },
  input: { height: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 14 },
  btn: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '900' },
});
