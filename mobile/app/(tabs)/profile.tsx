import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, Switch, Alert, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';
import { useAppConfig } from '../../src/context/AppConfigContext';
import { useOffline } from '../../src/context/OfflineContext';
import { EmptyState } from '../../src/components/EmptyState';

export default function ProfileScreen() {
  const router = useRouter();
  const { colors, isDark, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const { lastSyncedAt, syncFromBackend } = useAppConfig();
  const { items: offlineItems } = useOffline();

  if (!user) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
        <View style={{ padding: 16, gap: 14 }}>
          <Text style={[styles.heading, { color: colors.text }]}>Account</Text>
          <EmptyState
            icon="person-circle-outline"
            title="Welcome to NovoNex"
            subtitle="Sign in or create a free student account to track progress, watch classes, and take exams."
            actionLabel="Sign In"
            onAction={() => router.push('/auth/login')}
          />
          <TouchableOpacity
            onPress={() => router.push('/auth/register')}
            style={[styles.outlineBtn, { borderColor: colors.primary }]}
          >
            <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 14 }}>
              Create New Account
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const menuItems = [
    {
      label: `Offline Downloads${offlineItems.length > 0 ? ` (${offlineItems.length})` : ''}`,
      icon: 'cloud-download-outline' as const,
      route: '/downloads',
    },
    { label: 'My Orders & Receipts', icon: 'receipt-outline' as const, route: '/orders' },
    {
      label: `Notifications${(user.unread_notifications_count || 0) > 0 ? ` (${user.unread_notifications_count})` : ''}`,
      icon: 'notifications-outline' as const,
      route: '/notifications',
    },
    { label: 'Active Devices (Max 2)', icon: 'phone-portrait-outline' as const, route: '/devices' },
    { label: 'Shopping Cart', icon: 'cart-outline' as const, route: '/cart' },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <LinearGradient colors={['#0284c7', '#4f46e5']} style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarLetter}>{user.name.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user.name}</Text>
            <Text style={styles.phone}>{user.phone}</Text>
            {user.registration_number && (
              <Text style={styles.reg}>ID: {user.registration_number}</Text>
            )}
          </View>
          <View style={styles.pointsPill}>
            <Ionicons name="diamond" size={14} color="#fbbf24" />
            <Text style={styles.pointsText}>{user.points || 0} pts</Text>
          </View>
        </LinearGradient>

        {/* Preferences */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons name={isDark ? 'moon' : 'sunny'} size={20} color={colors.primary} />
              <Text style={[styles.rowLabel, { color: colors.text }]}>Dark Mode</Text>
            </View>
            <Switch value={isDark} onValueChange={toggleTheme} trackColor={{ true: colors.primary }} />
          </View>
        </View>

        {/* Account Menu */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {menuItems.map((item, idx) => (
            <TouchableOpacity
              key={item.label}
              onPress={() => router.push(item.route as any)}
              style={[styles.row, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name={item.icon} size={20} color={colors.primary} />
                <Text style={[styles.rowLabel, { color: colors.text }]}>{item.label}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Live Sync Status */}
        <TouchableOpacity
          onPress={syncFromBackend}
          style={[styles.syncCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={styles.rowLeft}>
            <Ionicons name="cloud-done-outline" size={20} color={colors.emerald} />
            <View>
              <Text style={[styles.rowLabel, { color: colors.text }]}>Auto-Sync Connected</Text>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                {lastSyncedAt
                  ? `Synced: ${new Date(lastSyncedAt).toLocaleTimeString()}`
                  : 'Tap to sync live updates from nexcourses.com'}
              </Text>
            </View>
          </View>
          <Ionicons name="refresh" size={18} color={colors.primary} />
        </TouchableOpacity>

        {/* Logout */}
        <TouchableOpacity
          onPress={() =>
            Alert.alert('Log Out', 'Are you sure you want to sign out?', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Log Out', style: 'destructive', onPress: () => logout() },
            ])
          }
          style={[styles.logoutBtn, { backgroundColor: colors.roseSoft }]}
        >
          <Ionicons name="log-out-outline" size={18} color={colors.rose} />
          <Text style={{ color: colors.rose, fontSize: 14, fontWeight: '800' }}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  heading: { fontSize: 22, fontWeight: '900' },
  scroll: { padding: 16, gap: 14, paddingBottom: 36 },
  profileCard: {
    borderRadius: 22,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { color: '#fff', fontSize: 24, fontWeight: '900' },
  name: { color: '#fff', fontSize: 17, fontWeight: '900' },
  phone: { color: '#e0f2fe', fontSize: 12.5, fontWeight: '600' },
  reg: { color: '#bae6fd', fontSize: 11, fontWeight: '700', marginTop: 2 },
  pointsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(2,6,23,0.45)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pointsText: { color: '#fde68a', fontSize: 12, fontWeight: '900' },
  card: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  syncCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowLabel: { fontSize: 14, fontWeight: '700' },
  outlineBtn: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutBtn: {
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
