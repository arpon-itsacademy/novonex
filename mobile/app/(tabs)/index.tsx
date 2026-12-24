import React, { useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';
import { useAppConfig } from '../../src/context/AppConfigContext';
import { useCart } from '../../src/context/CartContext';
import { CourseCard } from '../../src/components/CourseCard';
import { DiscountCountdownCard, MobileCountdownConfig } from '../../src/components/DiscountCountdownCard';
import { formatBDT, resolveMediaUrl } from '../../src/api/client';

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

  // Pull live blocks straight from your web Page Builder (/api/pages/home)
  const ribbonBlock = useMemo(
    () => homeBlocks.find((b) => b.type === 'top_announcement'),
    [homeBlocks]
  );
  const heroBlock = useMemo(
    () => homeBlocks.find((b) => b.type === 'hero'),
    [homeBlocks]
  );
  const standaloneCountdownBlock = useMemo(
    () => homeBlocks.find((b) => b.type === 'discount_countdown'),
    [homeBlocks]
  );

  // Build Hero or Standalone Discount Countdown config automatically from backend Page Builder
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
  const logoUrl = resolveMediaUrl(settings?.logo_url);
  const heroSettings = heroBlock?.settings || {};

  const handleRefresh = async () => {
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

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      {/* Top Bar */}
      <View style={[styles.topBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <View style={styles.brandRow}>
          {logoUrl ? (
            <Image source={{ uri: logoUrl }} style={styles.logo} resizeMode="contain" />
          ) : (
            <LinearGradient colors={['#0284c7', '#4f46e5']} style={styles.logoFallback}>
              <Text style={styles.logoLetter}>{siteName.charAt(0).toUpperCase()}</Text>
            </LinearGradient>
          )}
          <View>
            <Text style={[styles.brandName, { color: colors.text }]}>{siteName}</Text>
            <Text style={[styles.brandSub, { color: colors.textMuted }]}>
              {user ? `Hi, ${user.name.split(' ')[0]}` : 'Live Synced Academy'}
            </Text>
          </View>
        </View>

        <View style={styles.topActions}>
          <TouchableOpacity
            onPress={toggleTheme}
            style={[styles.iconBtn, { backgroundColor: colors.surfaceMuted }]}
          >
            <Ionicons name={isDark ? 'sunny' : 'moon'} size={18} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/cart')}
            style={[styles.iconBtn, { backgroundColor: colors.surfaceMuted }]}
          >
            <Ionicons name="cart-outline" size={19} color={colors.text} />
            {cartCount > 0 && (
              <View style={styles.badgeDot}>
                <Text style={styles.badgeDotText}>{cartCount}</Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => (user ? router.push('/notifications') : router.push('/auth/login'))}
            style={[styles.iconBtn, { backgroundColor: colors.surfaceMuted }]}
          >
            <Ionicons name="notifications-outline" size={19} color={colors.text} />
            {(user?.unread_notifications_count || 0) > 0 && (
              <View style={[styles.badgeDot, { backgroundColor: '#e11d48' }]}>
                <Text style={styles.badgeDotText}>
                  {Math.min(9, user?.unread_notifications_count || 0)}
                </Text>
              </View>
            )}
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
        {/* Live Top Announcement Ribbon (synced from Page Builder) */}
        {Boolean(ribbonBlock?.settings?.text) && (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => handleDynamicLink(ribbonBlock?.settings?.linkUrl)}
          >
            <LinearGradient
              colors={['#0369a1', '#0284c7', '#d97706']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.ribbon}
            >
              <View style={styles.ribbonBadge}>
                <Text style={styles.ribbonBadgeText}>
                  {ribbonBlock?.settings?.badge || 'OFFER'}
                </Text>
              </View>
              <Text style={styles.ribbonText} numberOfLines={2}>
                {ribbonBlock?.settings?.text}
              </Text>
              <Ionicons name="chevron-forward" size={16} color="#fff" />
            </LinearGradient>
          </TouchableOpacity>
        )}

        {/* Hero Banner (auto-synced from Page Builder) */}
        <LinearGradient
          colors={isDark ? ['#0f172a', '#020617'] : ['#0c4a6e', '#0369a1', '#1e3a8a']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          <View style={styles.heroBadge}>
            <Ionicons name="sparkles" size={13} color="#fbbf24" />
            <Text style={styles.heroBadgeText} numberOfLines={1}>
              {heroSettings.badge || "Bangladesh's Smart Online Learning Platform"}
            </Text>
          </View>

          <Text style={styles.heroTitle}>
            {heroSettings.titlePart1 || 'Learn Smarter with Top Mentors'}{' '}
            <Text style={styles.heroHighlight}>
              {heroSettings.titleHighlight || 'Concept to Excellence'}
            </Text>
          </Text>

          <Text style={styles.heroSub} numberOfLines={3}>
            {heroSettings.subtitle ||
              'Full HD recorded & live classes, chapter notes, 24/7 NexPilot AI doubt solving, and live online model tests.'}
          </Text>

          <View style={styles.heroButtons}>
            <TouchableOpacity
              onPress={() => handleDynamicLink(heroSettings.browseCoursesLink)}
              style={styles.heroPrimaryBtn}
              activeOpacity={0.85}
            >
              <Text style={styles.heroPrimaryText}>
                {heroSettings.browseCoursesBtn || 'Browse Courses'}
              </Text>
              <Ionicons name="arrow-forward" size={16} color="#020617" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => (user ? router.push('/(tabs)/my-courses') : router.push('/auth/login'))}
              style={styles.heroSecondaryBtn}
              activeOpacity={0.85}
            >
              <Ionicons name="play-circle-outline" size={17} color="#fff" />
              <Text style={styles.heroSecondaryText}>
                {user ? 'My Classes' : 'Sign In'}
              </Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>

        {/* Live Hero Discount Countdown (auto-toggles & updates from web Page Builder!) */}
        {activeCountdown && (
          <DiscountCountdownCard
            config={activeCountdown}
            onPressCta={(link) => handleDynamicLink(link)}
          />
        )}

        {/* Quick Actions Grid */}
        <View style={styles.quickGrid}>
          {[
            { label: 'My Classes', icon: 'play-circle' as const, color: '#0284c7', bg: colors.primarySoft, route: '/(tabs)/my-courses' },
            { label: 'Live Exams', icon: 'document-text' as const, color: '#4f46e5', bg: colors.indigoSoft, route: '/(tabs)/exams' },
            { label: 'My Orders', icon: 'receipt' as const, color: '#059669', bg: colors.emeraldSoft, route: user ? '/orders' : '/auth/login' },
            { label: 'Cart', icon: 'cart' as const, color: '#d97706', bg: colors.amberSoft, route: '/cart' },
          ].map((item) => (
            <TouchableOpacity
              key={item.label}
              onPress={() => router.push(item.route as any)}
              activeOpacity={0.8}
              style={[styles.quickCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <View style={[styles.quickIcon, { backgroundColor: item.bg }]}>
                <Ionicons name={item.icon} size={20} color={item.color} />
              </View>
              <Text style={[styles.quickLabel, { color: colors.text }]} numberOfLines={1}>
                {item.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Category Pills */}
        {categories.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Browse Categories</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
              {categories.slice(0, 10).map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => router.push({ pathname: '/(tabs)/courses', params: { category: cat.slug } })}
                  style={[styles.catChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <Text style={[styles.catChipText, { color: colors.text }]}>{cat.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Featured Course Bundles */}
        {bundles.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Course Bundles & Combos</Text>
              <Text style={[styles.sectionBadge, { color: colors.amber }]}>Save Big</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
              {bundles.map((b) => {
                const reg = Number(b.regular_price || 0);
                const sale = Number(b.sale_price || reg);
                const pct = reg > sale && reg > 0 ? Math.round(((reg - sale) / reg) * 100) : 0;
                const bThumb = resolveMediaUrl(b.thumbnail);
                return (
                  <TouchableOpacity
                    key={b.id}
                    onPress={() => router.push('/(tabs)/courses')}
                    activeOpacity={0.85}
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
                      <Text style={[styles.bundleCount, { color: colors.textMuted }]}>
                        {b.courses?.length || b.courses_count || 0} Courses Included
                      </Text>
                      <View style={styles.bundlePriceRow}>
                        <Text style={[styles.bundlePrice, { color: colors.primary }]}>
                          {formatBDT(sale)}
                        </Text>
                        {pct > 0 && (
                          <Text style={[styles.bundleOld, { color: colors.textMuted }]}>
                            {formatBDT(reg)}
                          </Text>
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Popular Courses */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Popular Courses</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/courses')}>
              <Text style={[styles.seeAll, { color: colors.primary }]}>See All →</Text>
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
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

        {/* Featured Mentors */}
        {teachers.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Our Expert Mentors</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
              {teachers.slice(0, 10).map((teacher) => {
                const avatar = resolveMediaUrl(teacher.photo_url || teacher.teacher_profile?.photo_url);
                return (
                  <View
                    key={teacher.id}
                    style={[styles.teacherCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  >
                    {avatar ? (
                      <Image source={{ uri: avatar }} style={styles.teacherAvatar} />
                    ) : (
                      <View style={[styles.teacherAvatar, { backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }]}>
                        <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 20 }}>
                          {teacher.name.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                    )}
                    <Text style={[styles.teacherName, { color: colors.text }]} numberOfLines={1}>
                      {teacher.name}
                    </Text>
                    <Text style={[styles.teacherRole, { color: colors.primary }]} numberOfLines={1}>
                      {teacher.designation || teacher.teacher_profile?.designation || 'Instructor'}
                    </Text>
                    <Text style={[styles.teacherInst, { color: colors.textMuted }]} numberOfLines={1}>
                      {teacher.institution || teacher.teacher_profile?.institution || 'NovoNex Faculty'}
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

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 36, height: 36, borderRadius: 10 },
  logoFallback: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoLetter: { color: '#fff', fontSize: 18, fontWeight: '900' },
  brandName: { fontSize: 17, fontWeight: '900', letterSpacing: -0.3 },
  brandSub: { fontSize: 11, fontWeight: '600' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badgeDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeDotText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 36 },
  ribbon: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ribbonBadge: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  ribbonBadgeText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  ribbonText: { color: '#fff', fontSize: 12, fontWeight: '700', flex: 1 },
  heroCard: {
    borderRadius: 24,
    padding: 20,
    gap: 12,
  },
  heroBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  heroBadgeText: { color: '#e0f2fe', fontSize: 11, fontWeight: '700' },
  heroTitle: { color: '#fff', fontSize: 24, fontWeight: '900', lineHeight: 31 },
  heroHighlight: { color: '#fbbf24' },
  heroSub: { color: '#cbd5e1', fontSize: 13, lineHeight: 19 },
  heroButtons: { flexDirection: 'row', gap: 10, marginTop: 4 },
  heroPrimaryBtn: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 13,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  heroPrimaryText: { color: '#020617', fontSize: 13.5, fontWeight: '900' },
  heroSecondaryBtn: {
    paddingHorizontal: 16,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  heroSecondaryText: { color: '#ffffff', fontSize: 13.5, fontWeight: '800' },
  quickGrid: { flexDirection: 'row', gap: 10 },
  quickCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 7,
  },
  quickIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: { fontSize: 11, fontWeight: '800' },
  section: { gap: 10, marginTop: 4 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 17, fontWeight: '900', letterSpacing: -0.2 },
  sectionBadge: { fontSize: 12, fontWeight: '800' },
  seeAll: { fontSize: 13, fontWeight: '800' },
  hList: { gap: 12, paddingRight: 8 },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  catChipText: { fontSize: 12.5, fontWeight: '700' },
  bundleCard: {
    width: 220,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  bundleImg: { width: '100%', height: 110, alignItems: 'center', justifyContent: 'center' },
  bundleBody: { padding: 12, gap: 4 },
  bundleTitle: { fontSize: 14, fontWeight: '800' },
  bundleCount: { fontSize: 11.5, fontWeight: '600' },
  bundlePriceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 },
  bundlePrice: { fontSize: 15, fontWeight: '900' },
  bundleOld: { fontSize: 11, textDecorationLine: 'line-through' },
  teacherCard: {
    width: 145,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
    gap: 4,
  },
  teacherAvatar: { width: 62, height: 62, borderRadius: 20, marginBottom: 4 },
  teacherName: { fontSize: 13.5, fontWeight: '800', textAlign: 'center' },
  teacherRole: { fontSize: 11, fontWeight: '700', textAlign: 'center' },
  teacherInst: { fontSize: 10.5, fontWeight: '500', textAlign: 'center' },
});
