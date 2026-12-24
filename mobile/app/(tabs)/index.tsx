import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Pressable,
  Image,
  RefreshControl,
  StyleSheet,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';
import { useAppConfig } from '../../src/context/AppConfigContext';
import { useCart } from '../../src/context/CartContext';
import { useOffline } from '../../src/context/OfflineContext';
import { CourseCard } from '../../src/components/CourseCard';
import { DiscountCountdownCard, MobileCountdownConfig } from '../../src/components/DiscountCountdownCard';
import { apiClient, formatBDT, resolveMediaUrl } from '../../src/api/client';
import { EnrolledCourseItem } from '../../src/types';

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good Morning';
  if (hr < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export default function HomeScreen() {
  const router = useRouter();
  const { colors, isDark, toggleTheme } = useTheme();
  const { user, refreshUser } = useAuth();
  const {
    settings,
    homeBlocks,
    courses,
    bundles,
    categories,
    teachers,
    isSyncing,
    syncFromBackend,
  } = useAppConfig();
  const { count: cartCount } = useCart();
  const { items: offlineItems } = useOffline();

  const [recentEnrolled, setRecentEnrolled] = useState<EnrolledCourseItem | null>(null);

  useEffect(() => {
    if (!user) {
      setRecentEnrolled(null);
      return;
    }
    apiClient
      .get('/student/my-courses')
      .then(({ data }) => {
        const list: EnrolledCourseItem[] = Array.isArray(data) ? data : data?.data || [];
        if (list.length > 0) setRecentEnrolled(list[0]);
      })
      .catch(() => {});
  }, [user]);

  const ribbonBlock = useMemo(() => homeBlocks.find((b) => b.type === 'top_announcement'), [homeBlocks]);
  const heroBlock = useMemo(() => homeBlocks.find((b) => b.type === 'hero'), [homeBlocks]);
  const standaloneCountdownBlock = useMemo(
    () => homeBlocks.find((b) => b.type === 'discount_countdown'),
    [homeBlocks]
  );

  const activeCountdown: MobileCountdownConfig | null = useMemo(() => {
    const hs = heroBlock?.settings || {};
    if (hs.countdownEnabled) {
      return {
        theme: hs.countdownTheme || 'sky_amber',
        badge: hs.countdownBadge,
        title: hs.countdownTitle,
        subtitle: hs.countdownSubtitle,
        discountPill: hs.countdownDiscountPill,
        regularPrice: hs.countdownRegularPrice,
        offerPrice: hs.countdownOfferPrice,
        couponCode: hs.countdownCouponCode,
        endDate: hs.countdownEndDate,
        ctaText: hs.countdownCtaText,
        ctaLink: hs.countdownCtaLink,
        hideWhenExpired: hs.countdownHideWhenExpired ?? true,
        expiredText: hs.countdownExpiredText,
      };
    }
    if (standaloneCountdownBlock?.settings) {
      const s = standaloneCountdownBlock.settings;
      return {
        theme: s.theme || 'sky_amber',
        badge: s.badge,
        title: s.title,
        subtitle: s.subtitle,
        discountPill: s.discountPill,
        regularPrice: s.regularPrice,
        offerPrice: s.offerPrice,
        couponCode: s.couponCode,
        endDate: s.endDate,
        ctaText: s.ctaText,
        ctaLink: s.ctaLink,
        hideWhenExpired: s.hideWhenExpired ?? true,
        expiredText: s.expiredText,
      };
    }
    return null;
  }, [heroBlock, standaloneCountdownBlock]);

  const siteName = settings?.site_name || 'NovoNex';
  const heroSettings = heroBlock?.settings || {};

  const handleRefresh = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    await Promise.all([syncFromBackend(), user ? refreshUser() : Promise.resolve()]);
  };

  const handleDynamicLink = (link?: string) => {
    if (!link || link === '/courses') {
      router.push('/(tabs)/courses');
      return;
    }
    if (link.startsWith('/courses/')) {
      const slug = link.replace('/courses/', '').split('?')[0];
      router.push(`/course/${slug}` as any);
      return;
    }
    if (link.includes('exam')) {
      router.push('/(tabs)/exams');
      return;
    }
    router.push('/(tabs)/courses');
  };

  const quickActions = [
    { label: 'My Classes', icon: 'play-circle' as const, color: '#0284c7', bg: 'rgba(2,132,199,0.14)', route: '/(tabs)/my-courses' },
    { label: 'Live Exams', icon: 'document-text' as const, color: '#6366f1', bg: 'rgba(99,102,241,0.14)', route: '/(tabs)/exams' },
    { label: 'Offline', icon: 'cloud-download' as const, color: '#059669', bg: 'rgba(5,150,105,0.14)', route: '/downloads', badge: offlineItems.length },
    { label: 'Cart', icon: 'cart' as const, color: '#d97706', bg: 'rgba(217,119,6,0.14)', route: '/cart', badge: cartCount },
    { label: 'My Orders', icon: 'receipt' as const, color: '#0ea5e9', bg: 'rgba(14,165,233,0.14)', route: user ? '/orders' : '/auth/login' },
    { label: 'Alerts', icon: 'notifications' as const, color: '#e11d48', bg: 'rgba(225,29,72,0.14)', route: user ? '/notifications' : '/auth/login', badge: user?.unread_notifications_count || 0 },
    { label: 'Devices', icon: 'phone-portrait' as const, color: '#8b5cf6', bg: 'rgba(139,92,246,0.14)', route: user ? '/devices' : '/auth/login' },
    { label: 'Explore', icon: 'compass' as const, color: '#14b8a6', bg: 'rgba(20,184,166,0.14)', route: '/(tabs)/courses' },
  ];

  const resumeThumb = resolveMediaUrl(recentEnrolled?.course?.thumbnail);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      {/* Native App Top Header */}
      <View style={[styles.topHeader, { backgroundColor: colors.bg }]}>
        <TouchableOpacity
          onPress={() => router.push(user ? '/(tabs)/profile' : '/auth/login')}
          activeOpacity={0.8}
          style={styles.userRow}
        >
          <LinearGradient colors={['#0284c7', '#4f46e5']} style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(user?.name || siteName).charAt(0).toUpperCase()}
            </Text>
          </LinearGradient>
          <View>
            <Text style={[styles.greetingSub, { color: colors.textMuted }]}>{getGreeting()} 👋</Text>
            <Text style={[styles.greetingName, { color: colors.text }]} numberOfLines={1}>
              {user ? user.name.split(' ')[0] : siteName}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.headerActions}>
          {user && (
            <View style={[styles.pointsChip, { backgroundColor: colors.amberSoft }]}>
              <Ionicons name="diamond" size={13} color={colors.amber} />
              <Text style={[styles.pointsText, { color: colors.amber }]}>{user.points || 0}</Text>
            </View>
          )}

          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              toggleTheme();
            }}
            style={[styles.circleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Ionicons name={isDark ? 'sunny' : 'moon'} size={17} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => (user ? router.push('/notifications') : router.push('/auth/login'))}
            style={[styles.circleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Ionicons name="notifications-outline" size={18} color={colors.text} />
            {(user?.unread_notifications_count || 0) > 0 && <View style={styles.redDot} />}
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isSyncing} onRefresh={handleRefresh} tintColor={colors.primary} />
        }
      >
        {/* Native Search Bar Trigger */}
        <Pressable
          android_ripple={{ color: colors.primarySoft }}
          onPress={() => router.push('/(tabs)/courses')}
          style={[styles.searchTrigger, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Ionicons name="search" size={18} color={colors.primary} />
          <Text style={[styles.searchPlaceholder, { color: colors.textMuted }]}>
            Search courses, chapters, mentors...
          </Text>
          <View style={[styles.filterIcon, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="options-outline" size={15} color={colors.primary} />
          </View>
        </Pressable>

        {/* Live Campaign Ticker (from Page Builder) */}
        {Boolean(ribbonBlock?.settings?.text) && (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => handleDynamicLink(ribbonBlock?.settings?.linkUrl)}
          >
            <LinearGradient
              colors={['#0369a1', '#0284c7', '#f59e0b']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.ticker}
            >
              <View style={styles.tickerBadge}>
                <Text style={styles.tickerBadgeText}>
                  {ribbonBlock?.settings?.badge || 'NEW'}
                </Text>
              </View>
              <Text style={styles.tickerText} numberOfLines={1}>
                {ribbonBlock?.settings?.text}
              </Text>
              <Ionicons name="chevron-forward" size={15} color="#fff" />
            </LinearGradient>
          </TouchableOpacity>
        )}

        {/* Continue Watching Spotlight Card (for logged-in students!) */}
        {recentEnrolled ? (
          <Pressable
            android_ripple={{ color: 'rgba(255,255,255,0.15)' }}
            onPress={() =>
              router.push({
                pathname: `/learning/${recentEnrolled.course.id}` as any,
                params: recentEnrolled.last_lesson_id
                  ? { lessonId: String(recentEnrolled.last_lesson_id) }
                  : {},
              })
            }
          >
            <LinearGradient
              colors={['#0f172a', '#1e293b']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.resumeCard}
            >
              <View style={styles.resumeTop}>
                <View style={styles.resumeBadge}>
                  <Ionicons name="play" size={10} color="#38bdf8" />
                  <Text style={styles.resumeBadgeText}>CONTINUE LEARNING</Text>
                </View>
                <Text style={styles.resumePct}>{recentEnrolled.progress_percentage || 0}%</Text>
              </View>

              <View style={styles.resumeBody}>
                {resumeThumb ? (
                  <Image source={{ uri: resumeThumb }} style={styles.resumeThumb} resizeMode="cover" />
                ) : (
                  <View style={[styles.resumeThumb, { backgroundColor: '#0284c7', alignItems: 'center', justifyContent: 'center' }]}>
                    <Ionicons name="play-circle" size={28} color="#fff" />
                  </View>
                )}
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={styles.resumeTitle} numberOfLines={2}>
                    {recentEnrolled.course.title}
                  </Text>
                  <Text style={styles.resumeMeta}>
                    {recentEnrolled.completed_lessons}/{recentEnrolled.total_lessons} classes completed
                  </Text>
                  <View style={styles.resumeTrack}>
                    <View
                      style={[
                        styles.resumeFill,
                        { width: `${Math.min(100, recentEnrolled.progress_percentage || 0)}%` },
                      ]}
                    />
                  </View>
                </View>
              </View>
            </LinearGradient>
          </Pressable>
        ) : (
          /* Sleek Mobile Welcome Promo Card for Guests */
          <LinearGradient
            colors={['#0369a1', '#1d4ed8', '#312e81']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.welcomeCard}
          >
            <View style={styles.welcomeTop}>
              <Ionicons name="sparkles" size={14} color="#fbbf24" />
              <Text style={styles.welcomeTag} numberOfLines={1}>
                {heroSettings.badge || 'Smart Online Learning'}
              </Text>
            </View>
            <Text style={styles.welcomeTitle}>
              {heroSettings.titleHighlight || 'Master Every Subject'} with Top Mentors
            </Text>
            <View style={styles.welcomeBtns}>
              <TouchableOpacity
                onPress={() => router.push('/auth/login')}
                style={styles.welcomePrimary}
                activeOpacity={0.85}
              >
                <Text style={styles.welcomePrimaryText}>Sign In</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/courses')}
                style={styles.welcomeSecondary}
                activeOpacity={0.85}
              >
                <Text style={styles.welcomeSecondaryText}>Explore Courses</Text>
              </TouchableOpacity>
            </View>
          </LinearGradient>
        )}

        {/* Live Hero Discount Countdown (Auto-synced from Page Builder!) */}
        {activeCountdown && (
          <DiscountCountdownCard
            config={activeCountdown}
            onPressCta={(link) => handleDynamicLink(link)}
          />
        )}

        {/* Native 4x2 Quick App Grid */}
        <View style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.gridWrap}>
            {quickActions.map((item) => (
              <Pressable
                key={item.label}
                android_ripple={{ color: colors.primarySoft, borderless: false }}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  router.push(item.route as any);
                }}
                style={styles.gridItem}
              >
                <View style={[styles.squircle, { backgroundColor: item.bg }]}>
                  <Ionicons name={item.icon} size={22} color={item.color} />
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <View style={styles.gridBadge}>
                      <Text style={styles.gridBadgeText}>{Math.min(99, item.badge)}</Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.gridLabel, { color: colors.text }]} numberOfLines={1}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Category Pills */}
        {categories.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Categories</Text>
              <TouchableOpacity onPress={() => router.push('/(tabs)/courses')}>
                <Text style={[styles.seeAll, { color: colors.primary }]}>All</Text>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
              {categories.slice(0, 12).map((cat) => (
                <Pressable
                  key={cat.id}
                  android_ripple={{ color: colors.primarySoft }}
                  onPress={() => router.push({ pathname: '/(tabs)/courses', params: { category: cat.slug } })}
                  style={[styles.catChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <Text style={[styles.catText, { color: colors.text }]}>{cat.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Popular Courses Carousel */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Popular Courses</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/courses')}>
              <Text style={[styles.seeAll, { color: colors.primary }]}>See All →</Text>
            </TouchableOpacity>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={262}
            decelerationRate="fast"
            contentContainerStyle={styles.hList}
          >
            {courses.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                compact
                onPress={() => router.push(`/course/${course.slug}` as any)}
              />
            ))}
          </ScrollView>
        </View>

        {/* Course Bundles */}
        {bundles.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Combo Bundles</Text>
              <View style={[styles.savePill, { backgroundColor: colors.amberSoft }]}>
                <Text style={{ color: colors.amber, fontSize: 10.5, fontWeight: '900' }}>BEST VALUE</Text>
              </View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
              {bundles.map((b) => {
                const reg = Number(b.regular_price || 0);
                const sale = Number(b.sale_price || reg);
                const bThumb = resolveMediaUrl(b.thumbnail);
                return (
                  <Pressable
                    key={b.id}
                    android_ripple={{ color: colors.primarySoft }}
                    onPress={() => router.push('/(tabs)/courses')}
                    style={[styles.bundleCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  >
                    {bThumb ? (
                      <Image source={{ uri: bThumb }} style={styles.bundleImg} resizeMode="cover" />
                    ) : (
                      <LinearGradient colors={['#0284c7', '#4f46e5']} style={styles.bundleImg}>
                        <Ionicons name="layers" size={28} color="#fff" />
                      </LinearGradient>
                    )}
                    <View style={styles.bundleBody}>
                      <Text style={[styles.bundleTitle, { color: colors.text }]} numberOfLines={2}>
                        {b.title}
                      </Text>
                      <Text style={{ color: colors.textMuted, fontSize: 11.5, fontWeight: '600' }}>
                        {b.courses?.length || b.courses_count || 0} Courses
                      </Text>
                      <View style={styles.priceRow}>
                        <Text style={{ color: colors.primary, fontSize: 15.5, fontWeight: '900' }}>
                          {formatBDT(sale)}
                        </Text>
                        {reg > sale && (
                          <Text style={{ color: colors.textMuted, fontSize: 11, textDecorationLine: 'line-through' }}>
                            {formatBDT(reg)}
                          </Text>
                        )}
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Featured Mentors */}
        {teachers.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Top Mentors</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
              {teachers.slice(0, 10).map((teacher) => {
                const avatar = resolveMediaUrl(teacher.photo_url || teacher.teacher_profile?.photo_url);
                return (
                  <View
                    key={teacher.id}
                    style={[styles.mentorCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  >
                    {avatar ? (
                      <Image source={{ uri: avatar }} style={styles.mentorAvatar} />
                    ) : (
                      <View style={[styles.mentorAvatar, { backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }]}>
                        <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 20 }}>
                          {teacher.name.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                    )}
                    <Text style={[styles.mentorName, { color: colors.text }]} numberOfLines={1}>
                      {teacher.name}
                    </Text>
                    <Text style={[styles.mentorRole, { color: colors.primary }]} numberOfLines={1}>
                      {teacher.designation || teacher.teacher_profile?.designation || 'Instructor'}
                    </Text>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const cardShadow = Platform.select({
  android: { elevation: 3 },
  ios: {
    shadowColor: '#0f172a',
    shadowOpacity: 0.07,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
  },
  default: {},
});

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
  },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontSize: 18, fontWeight: '900' },
  greetingSub: { fontSize: 11.5, fontWeight: '600' },
  greetingName: { fontSize: 17, fontWeight: '900', letterSpacing: -0.3 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pointsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pointsText: { fontSize: 12, fontWeight: '900' },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  redDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#e11d48',
  },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 32, gap: 14 },
  searchTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingLeft: 14,
    paddingRight: 8,
    borderRadius: 16,
    borderWidth: 1,
    ...cardShadow,
  },
  searchPlaceholder: { flex: 1, fontSize: 13.5, fontWeight: '600' },
  filterIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  ticker: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tickerBadge: { backgroundColor: 'rgba(255,255,255,0.22)', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  tickerBadgeText: { color: '#fff', fontSize: 9.5, fontWeight: '900' },
  tickerText: { color: '#fff', fontSize: 12, fontWeight: '700', flex: 1 },
  resumeCard: {
    borderRadius: 22,
    padding: 16,
    gap: 12,
    ...cardShadow,
  },
  resumeTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  resumeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(56,189,248,0.16)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  resumeBadgeText: { color: '#7dd3fc', fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
  resumePct: { color: '#38bdf8', fontSize: 14, fontWeight: '900' },
  resumeBody: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  resumeThumb: { width: 84, height: 60, borderRadius: 12 },
  resumeTitle: { color: '#fff', fontSize: 14.5, fontWeight: '800', lineHeight: 19 },
  resumeMeta: { color: '#94a3b8', fontSize: 11.5, fontWeight: '600' },
  resumeTrack: { height: 6, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 99, overflow: 'hidden' },
  resumeFill: { height: '100%', backgroundColor: '#38bdf8', borderRadius: 99 },
  welcomeCard: { borderRadius: 22, padding: 18, gap: 10, ...cardShadow },
  welcomeTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  welcomeTag: { color: '#e0f2fe', fontSize: 11, fontWeight: '700' },
  welcomeTitle: { color: '#fff', fontSize: 20, fontWeight: '900', lineHeight: 26 },
  welcomeBtns: { flexDirection: 'row', gap: 10, marginTop: 4 },
  welcomePrimary: {
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
  },
  welcomePrimaryText: { color: '#020617', fontSize: 13, fontWeight: '900' },
  welcomeSecondary: {
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  welcomeSecondaryText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  gridCard: {
    borderRadius: 22,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 8,
    ...cardShadow,
  },
  gridWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  gridItem: { width: '25%', alignItems: 'center', paddingVertical: 8, gap: 6, borderRadius: 14 },
  squircle: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  gridBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#e11d48',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  gridBadgeText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  gridLabel: { fontSize: 11, fontWeight: '700' },
  section: { gap: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 17.5, fontWeight: '900', letterSpacing: -0.3 },
  seeAll: { fontSize: 13, fontWeight: '800' },
  savePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  hList: { gap: 12, paddingRight: 8, paddingVertical: 2 },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
  },
  catText: { fontSize: 12.5, fontWeight: '800' },
  bundleCard: {
    width: 225,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    ...cardShadow,
  },
  bundleImg: { width: '100%', height: 112, alignItems: 'center', justifyContent: 'center' },
  bundleBody: { padding: 12, gap: 4 },
  bundleTitle: { fontSize: 14, fontWeight: '800' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 },
  mentorCard: {
    width: 136,
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
    gap: 4,
    ...cardShadow,
  },
  mentorAvatar: { width: 58, height: 58, borderRadius: 20, marginBottom: 4 },
  mentorName: { fontSize: 13, fontWeight: '800', textAlign: 'center' },
  mentorRole: { fontSize: 11, fontWeight: '700', textAlign: 'center' },
});
