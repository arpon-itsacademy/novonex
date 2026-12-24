import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import * as Clipboard from 'expo-clipboard';
import { apiClient, formatBDT, getEffectivePrice } from '../src/api/client';
import { useTheme } from '../src/context/ThemeContext';
import { useAuth } from '../src/context/AuthContext';
import { useCart } from '../src/context/CartContext';
import { useAppConfig } from '../src/context/AppConfigContext';
import { EmptyState } from '../src/components/EmptyState';

export default function CartScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user, refreshUser } = useAuth();
  const { items, removeFromCart, clearCart, subtotal } = useCart();
  const { settings } = useAppConfig();

  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  const [dynamicOfferDiscount, setDynamicOfferDiscount] = useState(0);
  const [dynamicOfferId, setDynamicOfferId] = useState<number | null>(null);
  const [dynamicOfferTitle, setDynamicOfferTitle] = useState<string | null>(null);

  const [pointsToRedeem, setPointsToRedeem] = useState('');
  const [paymentMode, setPaymentMode] = useState<'shurjopay' | 'manual_bkash' | 'manual_nagad'>('shurjopay');
  const [senderPhone, setSenderPhone] = useState(user?.phone || '');
  const [trxId, setTrxId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const manualMethods = settings?.manual_payment_settings?.methods?.filter((m) => m.enabled !== false) || [];

  useEffect(() => {
    if (items.length === 0) {
      setDynamicOfferDiscount(0);
      setDynamicOfferId(null);
      setDynamicOfferTitle(null);
      return;
    }
    apiClient
      .post('/dynamic-offers/evaluate', {
        course_ids: items.map((c) => c.id),
      })
      .then(({ data }) => {
        if (data?.eligible && Number(data?.discount_amount) > 0) {
          setDynamicOfferDiscount(Number(data.discount_amount));
          setDynamicOfferId(data.offer?.id || null);
          setDynamicOfferTitle(data.offer?.title || 'Special Offer');
        } else {
          setDynamicOfferDiscount(0);
          setDynamicOfferId(null);
          setDynamicOfferTitle(null);
        }
      })
      .catch(() => {});
  }, [items]);

  const handleApplyCoupon = async () => {
    if (!couponCode.trim() || items.length === 0) return;
    setValidatingCoupon(true);
    try {
      const { data } = await apiClient.post('/coupons/validate', {
        code: couponCode.trim().toUpperCase(),
        course_ids: items.map((c) => c.id),
        course_id: items[0].id,
        order_amount: Math.max(0, subtotal - dynamicOfferDiscount),
      });
      if (data?.valid) {
        setAppliedCoupon({
          code: couponCode.trim().toUpperCase(),
          discount: Number(data.discount_amount || 0),
        });
        Alert.alert('Coupon Applied', data.message || 'Discount applied to your cart!');
      } else {
        Alert.alert('Invalid Coupon', data?.message || 'Could not apply this coupon.');
      }
    } catch (err: any) {
      Alert.alert('Coupon Error', err.response?.data?.message || 'Invalid coupon code.');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const ptsNum = Math.max(0, Math.min(user?.points || 0, parseInt(pointsToRedeem || '0', 10) || 0));
  const finalAmount = Math.max(
    0,
    subtotal - dynamicOfferDiscount - (appliedCoupon?.discount || 0) - ptsNum
  );

  const handleCheckout = async () => {
    if (!user) {
      router.push('/auth/login');
      return;
    }
    if (items.length === 0) return;

    const payload: Record<string, any> = {
      course_ids: items.map((c) => c.id),
      course_id: items[0].id,
      coupon_code: appliedCoupon?.code || undefined,
      dynamic_offer_id: dynamicOfferId || undefined,
      points_to_redeem: ptsNum > 0 ? ptsNum : undefined,
    };

    if (paymentMode === 'shurjopay' && finalAmount > 0) {
      setSubmitting(true);
      try {
        const { data } = await apiClient.post('/orders/shurjopay/checkout', payload);
        if (data?.checkout_url) {
          await WebBrowser.openBrowserAsync(data.checkout_url);
          clearCart();
          await refreshUser();
          router.replace('/orders');
        } else {
          Alert.alert('Payment Notice', data?.message || 'Could not start online payment.');
        }
      } catch (err: any) {
        Alert.alert('Checkout Error', err.response?.data?.message || 'Payment initiation failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (finalAmount > 0 && (!senderPhone.trim() || !trxId.trim())) {
      Alert.alert('Missing Info', 'Please enter your sender mobile number and Transaction ID.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await apiClient.post('/orders/checkout', {
        ...payload,
        payment_method: finalAmount === 0 ? 'free' : paymentMode,
        sender_phone: senderPhone.trim(),
        transaction_ref: trxId.trim(),
      });
      clearCart();
      await refreshUser();
      Alert.alert('Order Submitted!', data?.message || 'Your order has been submitted successfully.', [
        { text: 'View My Orders', onPress: () => router.replace('/orders') },
      ]);
    } catch (err: any) {
      Alert.alert('Checkout Failed', err.response?.data?.message || 'Could not complete checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.bg, padding: 16 }]}>
        <EmptyState
          icon="cart-outline"
          title="Your cart is empty"
          subtitle="Browse our courses and add them to your cart to checkout."
          actionLabel="Explore Courses"
          onAction={() => router.replace('/(tabs)/courses')}
        />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.wrap, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
    >
      {/* Cart Items */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Selected Courses ({items.length})</Text>
        {items.map((c) => (
          <View key={c.id} style={[styles.itemRow, { borderTopColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemTitle, { color: colors.text }]} numberOfLines={2}>
                {c.title}
              </Text>
              <Text style={[styles.itemPrice, { color: colors.primary }]}>
                {formatBDT(getEffectivePrice(c.price, c.sale_price))}
              </Text>
            </View>
            <TouchableOpacity onPress={() => removeFromCart(c.id)} style={{ padding: 6 }}>
              <Ionicons name="trash-outline" size={18} color={colors.rose} />
            </TouchableOpacity>
          </View>
        ))}
      </View>

      {/* Coupon & Points */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Coupon & Reward Points</Text>
        <View style={styles.couponRow}>
          <TextInput
            value={couponCode}
            onChangeText={setCouponCode}
            placeholder="Enter coupon code"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="characters"
            style={[styles.input, { flex: 1, color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
          />
          <TouchableOpacity
            disabled={validatingCoupon}
            onPress={handleApplyCoupon}
            style={[styles.applyBtn, { backgroundColor: colors.indigo }]}
          >
            <Text style={styles.applyText}>{validatingCoupon ? '...' : 'Apply'}</Text>
          </TouchableOpacity>
        </View>

        {(user?.points || 0) > 0 && (
          <View style={styles.pointsWrap}>
            <Text style={[styles.smallLabel, { color: colors.textSecondary }]}>
              Available Points: {user?.points} pts (Optional redeem)
            </Text>
            <TextInput
              value={pointsToRedeem}
              onChangeText={setPointsToRedeem}
              keyboardType="numeric"
              placeholder="Points to redeem"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
            />
          </View>
        )}
      </View>

      {/* Payment Method */}
      {finalAmount > 0 && (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Payment Method</Text>
          <View style={styles.methodRow}>
            {[
              { id: 'shurjopay', label: 'Online Pay (shurjoPay)' },
              { id: 'manual_bkash', label: 'bKash Manual' },
              { id: 'manual_nagad', label: 'Nagad Manual' },
            ].map((m) => {
              const active = paymentMode === m.id;
              return (
                <TouchableOpacity
                  key={m.id}
                  onPress={() => setPaymentMode(m.id as any)}
                  style={[
                    styles.methodChip,
                    {
                      borderColor: active ? colors.primary : colors.border,
                      backgroundColor: active ? colors.primarySoft : colors.surfaceMuted,
                    },
                  ]}
                >
                  <Text style={[styles.methodText, { color: active ? colors.primary : colors.text }]}>
                    {m.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {paymentMode !== 'shurjopay' && (
            <View style={{ gap: 10, marginTop: 6 }}>
              {manualMethods.length > 0 && (
                <View style={[styles.numberBox, { backgroundColor: colors.amberSoft }]}>
                  {manualMethods.map((mm, idx) => (
                    <TouchableOpacity
                      key={idx}
                      onPress={() => {
                        Clipboard.setStringAsync(mm.number);
                        Alert.alert('Copied', `${mm.name}: ${mm.number} copied!`);
                      }}
                      style={styles.numberRow}
                    >
                      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 12.5 }}>
                        {mm.name}: {mm.number}
                      </Text>
                      <Ionicons name="copy-outline" size={14} color={colors.amber} />
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <TextInput
                value={senderPhone}
                onChangeText={setSenderPhone}
                placeholder="Sender Mobile Number (01XXXXXXXXX)"
                placeholderTextColor={colors.textMuted}
                keyboardType="phone-pad"
                style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
              />
              <TextInput
                value={trxId}
                onChangeText={setTrxId}
                placeholder="Transaction ID (TrxID)"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
                style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
              />
            </View>
          )}
        </View>
      )}

      {/* Order Summary */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Summary</Text>
        <View style={styles.sumRow}>
          <Text style={{ color: colors.textMuted }}>Subtotal</Text>
          <Text style={{ color: colors.text, fontWeight: '700' }}>{formatBDT(subtotal)}</Text>
        </View>
        {dynamicOfferDiscount > 0 && (
          <View style={styles.sumRow}>
            <Text style={{ color: colors.emerald }}>{dynamicOfferTitle || 'Bundle Offer'}</Text>
            <Text style={{ color: colors.emerald, fontWeight: '700' }}>-{formatBDT(dynamicOfferDiscount)}</Text>
          </View>
        )}
        {appliedCoupon && (
          <View style={styles.sumRow}>
            <Text style={{ color: colors.indigo }}>Coupon ({appliedCoupon.code})</Text>
            <Text style={{ color: colors.indigo, fontWeight: '700' }}>-{formatBDT(appliedCoupon.discount)}</Text>
          </View>
        )}
        {ptsNum > 0 && (
          <View style={styles.sumRow}>
            <Text style={{ color: colors.amber }}>Reward Points</Text>
            <Text style={{ color: colors.amber, fontWeight: '700' }}>-{formatBDT(ptsNum)}</Text>
          </View>
        )}
        <View style={[styles.sumRow, styles.totalRow, { borderTopColor: colors.border }]}>
          <Text style={[styles.totalLabel, { color: colors.text }]}>Total Payable</Text>
          <Text style={[styles.totalValue, { color: colors.primary }]}>{formatBDT(finalAmount)}</Text>
        </View>

        <TouchableOpacity
          disabled={submitting}
          onPress={handleCheckout}
          style={[styles.checkoutBtn, { backgroundColor: colors.primary }]}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.checkoutText}>
              {user ? `Confirm & Pay ${formatBDT(finalAmount)}` : 'Sign In to Checkout'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 12 },
  sectionTitle: { fontSize: 15.5, fontWeight: '800' },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10, borderTopWidth: 1 },
  itemTitle: { fontSize: 13.5, fontWeight: '700' },
  itemPrice: { fontSize: 14, fontWeight: '900', marginTop: 2 },
  couponRow: { flexDirection: 'row', gap: 8 },
  input: { height: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 13.5 },
  applyBtn: { paddingHorizontal: 18, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  applyText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  pointsWrap: { gap: 6 },
  smallLabel: { fontSize: 12, fontWeight: '700' },
  methodRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  methodChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1.5 },
  methodText: { fontSize: 12, fontWeight: '800' },
  numberBox: { borderRadius: 12, padding: 12, gap: 6 },
  numberRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalRow: { paddingTop: 10, borderTopWidth: 1, marginTop: 4 },
  totalLabel: { fontSize: 15, fontWeight: '900' },
  totalValue: { fontSize: 20, fontWeight: '900' },
  checkoutBtn: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  checkoutText: { color: '#fff', fontSize: 15, fontWeight: '900' },
});
