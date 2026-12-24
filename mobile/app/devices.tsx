import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiClient } from '../src/api/client';
import { DeviceSession } from '../src/types';
import { useTheme } from '../src/context/ThemeContext';

export default function DevicesScreen() {
  const { colors } = useTheme();
  const [devices, setDevices] = useState<DeviceSession[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get('/user/devices');
      setDevices(data?.devices || data || []);
    } catch {
      setDevices([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const revoke = async (id: number) => {
    try {
      await apiClient.delete(`/user/devices/${id}`);
      setDevices((prev) => prev.filter((d) => d.id !== id));
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Could not remove device.');
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      data={devices}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        <Text style={{ color: colors.textMuted, fontSize: 12.5, marginBottom: 4 }}>
          NovoNex allows up to 2 active devices simultaneously. Remove an old device if needed.
        </Text>
      }
      renderItem={({ item }) => (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="phone-portrait-outline" size={22} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>
              {item.name} {item.is_current ? '(This Device)' : ''}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 11.5 }}>
              IP: {item.ip_address || 'Unknown'}
            </Text>
          </View>
          {!item.is_current && (
            <TouchableOpacity
              onPress={() => revoke(item.id)}
              style={[styles.revokeBtn, { backgroundColor: colors.roseSoft }]}
            >
              <Text style={{ color: colors.rose, fontWeight: '800', fontSize: 12 }}>Remove</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, gap: 10 },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  revokeBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
});
