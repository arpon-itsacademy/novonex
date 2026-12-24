import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, ActivityIndicator, StyleSheet } from 'react-native';
import { apiClient, formatBDT } from '../src/api/client';
import { OrderRecord } from '../src/types';
import { useTheme } from '../src/context/ThemeContext';
import { EmptyState } from '../src/components/EmptyState';

export default function OrdersScreen() {
  const { colors } = useTheme();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get('/orders/my-orders')
      .then(({ data }) => {
        setOrders(Array.isArray(data) ? data : data?.data || data?.orders || []);
      })
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, []);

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
      data={orders}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={styles.list}
      renderItem={({ item }) => {
        const isPaid = item.payment_status === 'paid';
        const isPending = item.payment_status === 'pending';
        const badgeBg = isPaid ? colors.emeraldSoft : isPending ? colors.amberSoft : colors.roseSoft;
        const badgeColor = isPaid ? colors.emerald : isPending ? colors.amber : colors.rose;
        return (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.orderNum, { color: colors.text }]}>{item.order_number}</Text>
              <View style={[styles.badge, { backgroundColor: badgeBg }]}>
                <Text style={{ color: badgeColor, fontSize: 11, fontWeight: '900', textTransform: 'uppercase' }}>
                  {item.payment_status}
                </Text>
              </View>
            </View>
            <Text style={[styles.courseTitle, { color: colors.textSecondary }]} numberOfLines={2}>
              {item.course?.title ||
                item.items?.map((i) => i.course?.title).filter(Boolean).join(', ') ||
                'Course Order'}
            </Text>
            <View style={styles.rowBetween}>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                {new Date(item.created_at).toLocaleDateString()} • {item.payment_method}
              </Text>
              <Text style={{ color: colors.primary, fontSize: 16, fontWeight: '900' }}>
                {formatBDT(item.final_amount)}
              </Text>
            </View>
          </View>
        );
      }}
      ListEmptyComponent={
        <EmptyState
          icon="receipt-outline"
          title="No orders yet"
          subtitle="Your course orders and payment receipts will appear here."
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, gap: 12, paddingBottom: 32 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNum: { fontSize: 13.5, fontWeight: '900' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  courseTitle: { fontSize: 13.5, fontWeight: '700' },
});
