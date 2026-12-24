import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { apiClient } from '../../src/api/client';
import { useTheme } from '../../src/context/ThemeContext';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { colors } = useTheme();

  const [step, setStep] = useState<'phone' | 'reset'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const sendOtp = async () => {
    if (!phone.trim()) return;
    setLoading(true);
    try {
      const { data } = await apiClient.post('/auth/forgot-password/send-otp', { phone: phone.trim() });
      setStep('reset');
      Alert.alert('OTP Sent', data?.message || 'OTP sent to your mobile number.');
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Could not send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const resetPwd = async () => {
    if (!otp.trim() || password.length < 6) {
      Alert.alert('Invalid', 'Enter the OTP and a new password (min 6 characters).');
      return;
    }
    setLoading(true);
    try {
      await apiClient.post('/auth/forgot-password/verify-otp', { phone: phone.trim(), otp: otp.trim() });
      await apiClient.post('/auth/forgot-password/reset', {
        phone: phone.trim(),
        otp: otp.trim(),
        password,
        password_confirmation: password,
      });
      Alert.alert('Password Reset', 'Your password has been updated. You can now sign in.');
      router.replace('/auth/login');
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.bg }]}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>Reset Password</Text>
        {step === 'phone' ? (
          <>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              placeholder="Registered Mobile Number (01XXXXXXXXX)"
              placeholderTextColor={colors.textMuted}
              keyboardType="phone-pad"
              style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
            />
            <TouchableOpacity disabled={loading} onPress={sendOtp} style={[styles.btn, { backgroundColor: colors.primary }]}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Send OTP</Text>}
            </TouchableOpacity>
          </>
        ) : (
          <>
            <TextInput
              value={otp}
              onChangeText={setOtp}
              placeholder="6-digit OTP"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
            />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="New Password"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
            />
            <TouchableOpacity disabled={loading} onPress={resetPwd} style={[styles.btn, { backgroundColor: colors.emerald }]}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Update Password</Text>}
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', padding: 18 },
  card: { borderRadius: 22, borderWidth: 1, padding: 20, gap: 12 },
  title: { fontSize: 21, fontWeight: '900' },
  input: { height: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 14 },
  btn: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '900' },
});
