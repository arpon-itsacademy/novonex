import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';

export interface MobileCountdownConfig {
  theme?: string;
  badge?: string;
  title?: string;
  subtitle?: string;
  discountPill?: string;
  regularPrice?: string;
  offerPrice?: string;
  couponCode?: string;
  endDate?: string;
  ctaText?: string;
  ctaLink?: string;
  hideWhenExpired?: boolean;
  expiredText?: string;
}

interface Props {
  config: MobileCountdownConfig;
  onPressCta?: (link: string) => void;
}

const GRADIENT_THEMES: Record<string, [string, string, string]> = {
  sky_amber: ['#0284c7', '#4f46e5', '#f59e0b'],
  indigo_rose: ['#4f46e5', '#9333ea', '#f43f5e'],
  emerald_teal: ['#10b981', '#0d9488', '#0284c7'],
  crimson_gold: ['#e11d48', '#f97316', '#f59e0b'],
};

const pad2 = (n: number) => String(Math.max(0, n)).padStart(2, '0');

function calcRemaining(endDate?: string) {
  if (!endDate) return { days: 2, hours: 14, minutes: 35, seconds: 48, expired: false };
  const target = new Date(endDate).getTime();
  if (Number.isNaN(target)) return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: false };
  const diff = target - Date.now();
  if (diff <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  const totalSec = Math.floor(diff / 1000);
  return {
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
    expired: false,
  };
}

export const DiscountCountdownCard: React.FC<Props> = ({ config, onPressCta }) => {
  const [timeLeft, setTimeLeft] = useState(() => calcRemaining(config.endDate));
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setTimeLeft(calcRemaining(config.endDate));
    if (!config.endDate) return;
    const id = setInterval(() => setTimeLeft(calcRemaining(config.endDate)), 1000);
    return () => clearInterval(id);
  }, [config.endDate]);

  if (timeLeft.expired && (config.hideWhenExpired ?? true)) {
    return null;
  }

  const gradient = GRADIENT_THEMES[config.theme || 'sky_amber'] || GRADIENT_THEMES.sky_amber;

  const copyCoupon = async () => {
    if (!config.couponCode) return;
    await Clipboard.setStringAsync(config.couponCode.trim());
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const units = [
    { label: 'DAYS', value: pad2(timeLeft.days) },
    { label: 'HRS', value: pad2(timeLeft.hours) },
    { label: 'MINS', value: pad2(timeLeft.minutes) },
    { label: 'SECS', value: pad2(timeLeft.seconds) },
  ];

  return (
    <LinearGradient
      colors={gradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.outerBorder}
    >
      <View style={styles.innerCard}>
        {/* Top Row: Badge + Discount Pill */}
        <View style={styles.topRow}>
          <View style={styles.badgePill}>
            <Ionicons name="flame" size={13} color="#fbbf24" />
            <Text style={styles.badgeText} numberOfLines={1}>
              {config.badge || 'FLASH SALE • LIMITED TIME'}
            </Text>
          </View>
          {Boolean(config.discountPill) && (
            <View style={styles.discountPill}>
              <Text style={styles.discountPillText}>{config.discountPill}</Text>
            </View>
          )}
        </View>

        {/* Title & Subtitle */}
        <Text style={styles.title}>{config.title || 'Special Course Discount Offer!'}</Text>
        {Boolean(config.subtitle) && <Text style={styles.subtitle}>{config.subtitle}</Text>}

        {/* Live 4-Tile Countdown */}
        <View style={styles.timerRow}>
          {units.map((u) => (
            <View key={u.label} style={styles.digitTile}>
              <Text style={styles.digitValue}>{u.value}</Text>
              <Text style={styles.digitLabel}>{u.label}</Text>
            </View>
          ))}
        </View>

        {/* Price + Copyable Coupon */}
        {(Boolean(config.offerPrice) || Boolean(config.regularPrice) || Boolean(config.couponCode)) && (
          <View style={styles.metaRow}>
            <View style={styles.priceWrap}>
              {Boolean(config.offerPrice) && (
                <Text style={styles.offerPrice}>{config.offerPrice}</Text>
              )}
              {Boolean(config.regularPrice) && (
                <Text style={styles.regularPrice}>{config.regularPrice}</Text>
              )}
            </View>
            {Boolean(config.couponCode) && (
              <TouchableOpacity
                onPress={copyCoupon}
                activeOpacity={0.8}
                style={styles.couponBtn}
              >
                <Ionicons name="pricetag" size={13} color="#38bdf8" />
                <Text style={styles.couponText}>{config.couponCode}</Text>
                <Ionicons
                  name={copied ? 'checkmark-circle' : 'copy-outline'}
                  size={14}
                  color={copied ? '#34d399' : '#94a3b8'}
                />
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* CTA Button */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => onPressCta?.(config.ctaLink || '/courses')}
        >
          <LinearGradient
            colors={[gradient[0], gradient[1]]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.ctaButton}
          >
            <Text style={styles.ctaText}>{config.ctaText || 'Claim Discount Now'}</Text>
            <Ionicons name="arrow-forward" size={16} color="#ffffff" />
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  outerBorder: {
    borderRadius: 22,
    padding: 2,
    marginVertical: 8,
  },
  innerCard: {
    backgroundColor: '#020617',
    borderRadius: 20,
    padding: 18,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
    flexShrink: 1,
  },
  badgeText: {
    color: '#7dd3fc',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  discountPill: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  discountPillText: {
    color: '#020617',
    fontSize: 11,
    fontWeight: '900',
  },
  title: {
    color: '#ffffff',
    fontSize: 19,
    fontWeight: '900',
    lineHeight: 25,
  },
  subtitle: {
    color: '#cbd5e1',
    fontSize: 12.5,
    lineHeight: 18,
  },
  timerRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  digitTile: {
    flex: 1,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.25)',
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: 'center',
  },
  digitValue: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  digitLabel: {
    color: '#7dd3fc',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  priceWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  offerPrice: {
    color: '#fbbf24',
    fontSize: 22,
    fontWeight: '900',
  },
  regularPrice: {
    color: '#64748b',
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'line-through',
  },
  couponBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(56, 189, 248, 0.45)',
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
  },
  couponText: {
    color: '#e0f2fe',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  ctaButton: {
    borderRadius: 13,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
});
