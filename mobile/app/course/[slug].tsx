import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { apiClient, formatBDT, getEffectivePrice, resolveMediaUrl } from '../../src/api/client';
import { Course, CourseSection } from '../../src/types';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';
import { useCart } from '../../src/context/CartContext';

export default function CourseDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { addToCart, isInCart } = useCart();

  const [course, setCourse] = useState<Course | null>(null);
  const [sections, setSections] = useState<CourseSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [openSectionId, setOpenSectionId] = useState<number | null>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    apiClient
      .get(`/courses/${slug}`)
      .then(({ data }) => {
        const c = data?.course || data;
        setCourse(c);
        const secs = c?.sections || data?.sections || [];
        setSections(secs);
        if (secs.length > 0) setOpenSectionId(secs[0].id);
      })
      .catch(() => {
        Alert.alert('Not Found', 'Could not load course details.');
      })
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!course) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <Text style={{ color: colors.textMuted }}>Course not found.</Text>
      </View>
    );
  }

  const thumb = resolveMediaUrl(course.thumbnail);
  const price = Number(course.price || 0);
  const effective = getEffectivePrice(price, course.sale_price);
  const hasDiscount = price > 0 && effective < price;
  const inCart = isInCart(course.id);

  const handleEnrollFree = async () => {
    if (!user) {
      router.push('/auth/login');
      return;
    }
    setEnrolling(true);
    try {
      await apiClient.post(`/courses/${course.id}/enroll-free`);
      setCourse({ ...course, is_enrolled: true });
      Alert.alert('Enrolled!', 'You now have access to this course.', [
        { text: 'Start Learning', onPress: () => router.push(`/learning/${course.id}` as any) },
      ]);
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Could not enroll in this course.');
    } finally {
      setEnrolling(false);
    }
  };

  const handleBuyNow = () => {
    addToCart(course);
    router.push('/cart');
  };

  const stripHtml = (html?: string | null) =>
    (html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

  return (
    <View style={[styles.wrap, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {thumb ? (
          <Image source={{ uri: thumb }} style={styles.banner} resizeMode="cover" />
        ) : (
          <View style={[styles.banner, { backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' }]}>
            <Ionicons name="book" size={48} color={colors.primary} />
          </View>
        )}

        <View style={styles.content}>
          <Text style={[styles.title, { color: colors.text }]}>{course.title}</Text>

          <View style={styles.statsRow}>
            <View style={[styles.statPill, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name="play-circle" size={14} color={colors.primary} />
              <Text style={[styles.statText, { color: colors.primary }]}>
                {course.lessons_count ?? sections.reduce((s, sec) => s + (sec.lessons?.length || 0), 0)} Lessons
              </Text>
            </View>
            <View style={[styles.statPill, { backgroundColor: colors.emeraldSoft }]}>
              <Ionicons name="people" size={14} color={colors.emerald} />
              <Text style={[styles.statText, { color: colors.emerald }]}>
                {(course.enrollments_count || 0) + (course.fake_enrollment_count || 0)} Students
              </Text>
            </View>
          </View>

          {Boolean(course.short_description || course.description) && (
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>About This Course</Text>
              <Text style={[styles.desc, { color: colors.textSecondary }]}>
                {stripHtml(course.short_description || course.description)}
              </Text>
            </View>
          )}

          {/* Instructors */}
          {(course.instructors?.length || course.instructor) && (
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Instructors</Text>
              {(course.instructors?.length ? course.instructors : course.instructor ? [course.instructor] : []).map(
                (inst) => (
                  <View key={inst.id} style={styles.instRow}>
                    <View style={[styles.instAvatar, { backgroundColor: colors.primarySoft }]}>
                      <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 16 }}>
                        {inst.name.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.instName, { color: colors.text }]}>{inst.name}</Text>
                      <Text style={[styles.instSub, { color: colors.textMuted }]}>
                        {inst.designation || inst.teacher_profile?.designation || 'Course Mentor'}
                      </Text>
                    </View>
                  </View>
                )
              )}
            </View>
          )}

          {/* Curriculum */}
          {sections.length > 0 && (
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Course Curriculum ({sections.length} Modules)
              </Text>
              {sections.map((sec) => {
                const isOpen = openSectionId === sec.id;
                return (
                  <View key={sec.id} style={[styles.secBox, { borderColor: colors.border }]}>
                    <TouchableOpacity
                      onPress={() => setOpenSectionId(isOpen ? null : sec.id)}
                      style={styles.secHeader}
                    >
                      <Text style={[styles.secTitle, { color: colors.text }]} numberOfLines={2}>
                        {sec.title}
                      </Text>
                      <Ionicons
                        name={isOpen ? 'chevron-up' : 'chevron-down'}
                        size={18}
                        color={colors.textMuted}
                      />
                    </TouchableOpacity>
                    {isOpen &&
                      (sec.lessons || []).map((lesson) => (
                        <TouchableOpacity
                          key={lesson.id}
                          disabled={!course.is_enrolled && !lesson.is_preview}
                          onPress={() =>
                            router.push({
                              pathname: `/learning/${course.id}` as any,
                              params: { lessonId: String(lesson.id) },
                            })
                          }
                          style={[styles.lessonRow, { borderTopColor: colors.border }]}
                        >
                          <Ionicons
                            name={course.is_enrolled || lesson.is_preview ? 'play-circle' : 'lock-closed'}
                            size={17}
                            color={course.is_enrolled || lesson.is_preview ? colors.primary : colors.textMuted}
                          />
                          <Text style={[styles.lessonTitle, { color: colors.textSecondary }]} numberOfLines={1}>
                            {lesson.title}
                          </Text>
                          {lesson.is_preview && !course.is_enrolled && (
                            <View style={[styles.previewTag, { backgroundColor: colors.emeraldSoft }]}>
                              <Text style={[styles.previewTagText, { color: colors.emerald }]}>Preview</Text>
                            </View>
                          )}
                        </TouchableOpacity>
                      ))}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Bottom Sticky Action Bar */}
      <View style={[styles.bottomBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <View>
          <Text style={[styles.priceLabel, { color: colors.textMuted }]}>Course Fee</Text>
          <View style={styles.priceRow}>
            <Text style={[styles.priceMain, { color: effective === 0 ? colors.emerald : colors.primary }]}>
              {effective === 0 ? 'FREE' : formatBDT(effective)}
            </Text>
            {hasDiscount && (
              <Text style={[styles.priceOld, { color: colors.textMuted }]}>{formatBDT(price)}</Text>
            )}
          </View>
        </View>

        {course.is_enrolled ? (
          <TouchableOpacity
            onPress={() => router.push(`/learning/${course.id}` as any)}
            style={[styles.ctaBtn, { backgroundColor: colors.emerald }]}
          >
            <Ionicons name="play" size={16} color="#fff" />
            <Text style={styles.ctaText}>Open Classroom</Text>
          </TouchableOpacity>
        ) : effective === 0 ? (
          <TouchableOpacity
            disabled={enrolling}
            onPress={handleEnrollFree}
            style={[styles.ctaBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.ctaText}>{enrolling ? 'Enrolling...' : 'Enroll For Free'}</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.dualBtns}>
            <TouchableOpacity
              onPress={() => addToCart(course)}
              style={[styles.cartBtn, { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}
            >
              <Ionicons name={inCart ? 'checkmark' : 'cart-outline'} size={18} color={colors.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleBuyNow}
              style={[styles.ctaBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={styles.ctaText}>Buy Now</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingBottom: 110 },
  banner: { width: '100%', aspectRatio: 16 / 9 },
  content: { padding: 16, gap: 14 },
  title: { fontSize: 21, fontWeight: '900', lineHeight: 28 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statText: { fontSize: 12, fontWeight: '800' },
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 10 },
  sectionTitle: { fontSize: 15.5, fontWeight: '800' },
  desc: { fontSize: 13.5, lineHeight: 21 },
  instRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  instAvatar: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  instName: { fontSize: 14, fontWeight: '800' },
  instSub: { fontSize: 12 },
  secBox: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  secHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, gap: 8 },
  secTitle: { fontSize: 13.5, fontWeight: '800', flex: 1 },
  lessonRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderTopWidth: 1 },
  lessonTitle: { fontSize: 12.5, fontWeight: '600', flex: 1 },
  previewTag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  previewTagText: { fontSize: 10, fontWeight: '800' },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    paddingBottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  priceLabel: { fontSize: 11, fontWeight: '600' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  priceMain: { fontSize: 20, fontWeight: '900' },
  priceOld: { fontSize: 12.5, textDecorationLine: 'line-through' },
  dualBtns: { flexDirection: 'row', gap: 8 },
  cartBtn: {
    width: 46,
    height: 46,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaBtn: {
    paddingHorizontal: 22,
    height: 46,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  ctaText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },
});
