import React from 'react';
import { View, Text, Image, Pressable, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Course } from '../types';
import { formatBDT, getEffectivePrice, resolveMediaUrl } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { useCart } from '../context/CartContext';

interface Props {
  course: Course;
  onPress: () => void;
  compact?: boolean;
}

export const CourseCard: React.FC<Props> = ({ course, onPress, compact = false }) => {
  const { colors } = useTheme();
  const { addToCart, isInCart } = useCart();

  const thumb = resolveMediaUrl(course.thumbnail);
  const price = Number(course.price || 0);
  const effective = getEffectivePrice(price, course.sale_price);
  const discountPct = price > 0 && effective < price ? Math.round(((price - effective) / price) * 100) : 0;
  const instructorName =
    course.instructors?.[0]?.name || course.instructor?.name || 'NovoNex Faculty';
  const inCart = isInCart(course.id);

  return (
    <Pressable
      android_ripple={{ color: colors.primarySoft }}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          width: compact ? 250 : '100%',
          opacity: pressed && Platform.OS === 'ios' ? 0.92 : 1,
        },
      ]}
    >
      {/* Thumbnail */}
      <View style={[styles.thumbWrap, { backgroundColor: colors.surfaceMuted }]}>
        {thumb ? (
          <Image source={{ uri: thumb }} style={styles.thumb} resizeMode="cover" />
        ) : (
          <View style={styles.thumbFallback}>
            <Ionicons name="book" size={32} color={colors.primary} />
          </View>
        )}

        {discountPct > 0 && (
          <View style={styles.discountBadge}>
            <Text style={styles.discountText}>{discountPct}% OFF</Text>
          </View>
        )}

        {course.is_enrolled && (
          <View style={styles.enrolledBadge}>
            <Ionicons name="checkmark-circle" size={12} color="#fff" />
            <Text style={styles.enrolledText}>Enrolled</Text>
          </View>
        )}
      </View>

      {/* Body */}
      <View style={styles.body}>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
          {course.title}
        </Text>

        <View style={styles.metaRow}>
          <Ionicons name="person-circle-outline" size={14} color={colors.textMuted} />
          <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={1}>
            {instructorName}
          </Text>
          {typeof course.lessons_count === 'number' && (
            <>
              <Text style={{ color: colors.textMuted }}>•</Text>
              <Text style={[styles.metaText, { color: colors.textMuted }]}>
                {course.lessons_count} Classes
              </Text>
            </>
          )}
        </View>

        <View style={[styles.footer, { borderTopColor: colors.border }]}>
          <View style={styles.priceBlock}>
            {effective === 0 ? (
              <Text style={[styles.priceMain, { color: colors.emerald }]}>FREE</Text>
            ) : (
              <>
                <Text style={[styles.priceMain, { color: colors.primary }]}>
                  {formatBDT(effective)}
                </Text>
                {discountPct > 0 && (
                  <Text style={[styles.priceOld, { color: colors.textMuted }]}>
                    {formatBDT(price)}
                  </Text>
                )}
              </>
            )}
          </View>

          {course.is_enrolled ? (
            <View style={[styles.actionPill, { backgroundColor: colors.emeraldSoft }]}>
              <Text style={[styles.actionPillText, { color: colors.emerald }]}>Continue</Text>
            </View>
          ) : effective > 0 ? (
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                addToCart(course);
              }}
              style={[
                styles.actionPill,
                { backgroundColor: inCart ? colors.emeraldSoft : colors.primarySoft },
              ]}
            >
              <Ionicons
                name={inCart ? 'checkmark' : 'cart-outline'}
                size={14}
                color={inCart ? colors.emerald : colors.primary}
              />
              <Text
                style={[
                  styles.actionPillText,
                  { color: inCart ? colors.emerald : colors.primary },
                ]}
              >
                {inCart ? 'In Cart' : 'Add'}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={[styles.actionPill, { backgroundColor: colors.primarySoft }]}>
              <Text style={[styles.actionPillText, { color: colors.primary }]}>Enroll Free</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    ...Platform.select({
      android: { elevation: 3 },
      ios: {
        shadowColor: '#0f172a',
        shadowOpacity: 0.08,
        shadowOffset: { width: 0, height: 4 },
        shadowRadius: 10,
      },
      default: {},
    }),
  },
  thumbWrap: {
    width: '100%',
    aspectRatio: 16 / 9,
    position: 'relative',
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  thumbFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discountBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: '#e11d48',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  discountText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '900',
  },
  enrolledBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: '#059669',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  enrolledText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  body: {
    padding: 13,
    gap: 8,
  },
  title: {
    fontSize: 14.5,
    fontWeight: '800',
    lineHeight: 20,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaText: {
    fontSize: 11.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
  },
  priceBlock: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  priceMain: {
    fontSize: 16,
    fontWeight: '900',
  },
  priceOld: {
    fontSize: 11.5,
    fontWeight: '600',
    textDecorationLine: 'line-through',
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  actionPillText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
