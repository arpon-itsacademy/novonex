import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { apiClient } from '../src/api/client';
import { NotificationItem } from '../src/types';
import { useTheme } from '../src/context/ThemeContext';
import { useAuth } from '../src/context/AuthContext';
import { EmptyState } from '../src/components/EmptyState';

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const { refreshUser } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get('/notifications');
      setItems(Array.isArray(data) ? data : data?.data || data?.notifications || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markAllRead = async () => {
    try {
      await apiClient.post('/notifications/read-all');
      setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })));
      await refreshUser();
    } catch {}
  };

  const markOneRead = async (id: string) => {
    try {
      await apiClient.post(`/notifications/${id}/read`);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));
      await refreshUser();
    } catch {}
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {items.some((n) => !n.read_at) && (
        <TouchableOpacity onPress={markAllRead} style={[styles.markAllBtn, { backgroundColor: colors.primarySoft }]}>
          <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12.5 }}>Mark All as Read</Text>
        </TouchableOpacity>
      )}
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const unread = !item.read_at;
          return (
            <TouchableOpacity
              onPress={() => unread && markOneRead(item.id)}
              style={[
                styles.card,
                {
                  backgroundColor: unread ? colors.primarySoft : colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.title, { color: colors.text }]}>
                {item.data?.title || 'Notification'}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                {item.data?.message || item.data?.body || ''}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                {new Date(item.created_at).toLocaleString()}
              </Text>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <EmptyState
            icon="notifications-off-outline"
            title="All caught up"
            subtitle="Announcements, payment approvals, and class reminders appear here."
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  markAllBtn: { margin: 16, marginBottom: 4, padding: 10, borderRadius: 12, alignItems: 'center' },
  list: { padding: 16, gap: 10, paddingBottom: 32 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 5 },
  title: { fontSize: 14, fontWeight: '800' },
});
