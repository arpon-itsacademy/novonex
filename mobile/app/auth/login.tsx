import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';

export default function LoginScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { loginWithCredentials } = useAuth();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!phone.trim() || !password) {
      Alert.alert('Required', 'Please enter your mobile number/email and password.');
      return;
    }
    setLoading(true);
    try {
      await loginWithCredentials(phone.trim(), password);
      router.replace('/(tabs)');
    } catch (err: any) {
      Alert.alert('Login Failed', err.response?.data?.message || 'Invalid credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.wrap, { backgroundColor: colors.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>Welcome Back</Text>
        <Text style={[styles.sub, { color: colors.textMuted }]}>
          Sign in with your NovoNex mobile number or email.
        </Text>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Mobile Number or Email</Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            placeholder="01XXXXXXXXX or email"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Password</Text>
          <View style={[styles.pwdWrap, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Enter password"
              placeholderTextColor={colors.textMuted}
              secureTextEntry={!showPwd}
              style={[styles.pwdInput, { color: colors.text }]}
            />
            <TouchableOpacity onPress={() => setShowPwd(!showPwd)} style={{ padding: 10 }}>
              <Ionicons name={showPwd ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity onPress={() => router.push('/auth/forgot-password')} style={{ alignSelf: 'flex-end' }}>
          <Text style={{ color: colors.primary, fontSize: 12.5, fontWeight: '700' }}>Forgot Password?</Text>
        </TouchableOpacity>

        <TouchableOpacity
          disabled={loading}
          onPress={handleLogin}
          style={[styles.submitBtn, { backgroundColor: colors.primary }]}
        >
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Sign In</Text>}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.replace('/auth/register')} style={{ alignItems: 'center', marginTop: 6 }}>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>
            New here? <Text style={{ color: colors.primary, fontWeight: '800' }}>Create Account</Text>
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', padding: 18 },
  card: { borderRadius: 22, borderWidth: 1, padding: 20, gap: 14 },
  title: { fontSize: 22, fontWeight: '900' },
  sub: { fontSize: 13 },
  field: { gap: 6 },
  label: { fontSize: 12.5, fontWeight: '700' },
  input: { height: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 14 },
  pwdWrap: { flexDirection: 'row', alignItems: 'center', height: 46, borderRadius: 12, borderWidth: 1, paddingLeft: 14 },
  pwdInput: { flex: 1, fontSize: 14 },
  submitBtn: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  submitText: { color: '#fff', fontSize: 15, fontWeight: '900' },
});
