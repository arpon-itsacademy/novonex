import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { apiClient, resolveMediaUrl } from '../../src/api/client';
import { EnrolledCourseItem } from '../../src/types';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';
import { useOffline } from '../../src/context/OfflineContext';
import { EmptyState } from '../../src/components/EmptyState';

export default function MyCoursesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { items: offlineItems } = useOffline();

  const [courses, setCourses] = useState<EnrolledCourseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadMyCourses = useCallback(
    async (isRefresh = false) => {
      if (!user) {
        setCourses([]);
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const { data } = await apiClient.get('/student/my-courses');
        setCourses(Array.isArray(data) ? data : data?.data || []);
      } catch {
        setCourses([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user]
  );

  useEffect(() => {
    loadMyCourses(false);
  }, [loadMyCourses]);

  if (!user) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
        <View style={{ padding: 16 }}>
          <Text style={[styles.heading, { color: colors.text }]}>My Learning</Text>
          <EmptyState
            icon="lock-closed-outline"
            title="Sign in to access your classes"
            subtitle="Watch your enrolled course videos, download lecture notes, and chat with NexPilot AI."
            actionLabel="Sign In"
            onAction={() => router.push('/auth/login')}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
        <View>
          <Text style={[styles.heading, { color: colors.text }]}>My Learning</Text>
          <Text style={[styles.sub, { color: colors.textMuted }]}>
            {courses.length} Enrolled Course{courses.length === 1 ? '' : 's'}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push('/downloads')}
          style={[styles.secondaryBtn, { backgroundColor: colors.primarySoft }]}
        >
          <Ionicons name="cloud-download-outline" size={16} color={colors.primary} />
          <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>
            Offline ({offlineItems.length})
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={courses}
          keyExtractor={(item) => String(item.course.id)}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadMyCourses(true)}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => {
            const thumb = resolveMediaUrl(item.course.thumbnail);
            return (
              <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.topRow}>
                  {thumb ? (
                    <Image source={{ uri: thumb }} style={styles.thumb} resizeMode="cover" />
                  ) : (
                    <View style={[styles.thumb, { backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }]}>
                      <Ionicons name="book" size={24} color={colors.primary} />
                    </View>
                  )}
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
                      {item.course.title}
                    </Text>
                    <Text style={[styles.meta, { color: colors.textMuted }]}>
                      {item.completed_lessons} / {item.total_lessons} Lessons Completed
                    </Text>
                    {item.is_expired && (
                      <Text style={{ color: colors.rose, fontSize: 11, fontWeight: '800' }}>
                        Access Expired
                      </Text>
                    )}
                  </View>
                </View>

                {/* Progress Bar */}
                <View style={styles.progressWrap}>
                  <View style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.min(100, Math.max(0, item.progress_percentage || 0))}%`,
                          backgroundColor: colors.primary,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.pctText, { color: colors.primary }]}>
                    {item.progress_percentage || 0}%
                  </Text>
                </View>

                {/* Actions */}
                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    disabled={item.is_expired}
                    onPress={() =>
                      router.push({
                        pathname: `/learning/${item.course.id}` as any,
                        params: item.last_lesson_id ? { lessonId: String(item.last_lesson_id) } : {},
                      })
                    }
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: item.is_expired ? colors.surfaceMuted : colors.primary },
                    ]}
                  >
                    <Ionicons name="play" size={15} color={item.is_expired ? colors.textMuted : '#fff'} />
                    <Text style={[styles.primaryBtnText, { color: item.is_expired ? colors.textMuted : '#fff' }]}>
                      Continue Class
                    </Text>
                  </TouchableOpacity>

                  {item.has_nexpilot && (
                    <TouchableOpacity
                      onPress={() => router.push(`/nexpilot/${item.course.id}` as any)}
                      style={[styles.secondaryBtn, { backgroundColor: colors.indigoSoft }]}
                    >
                      <Ionicons name="sparkles" size={15} color={colors.indigo} />
                      <Text style={[styles.secondaryBtnText, { color: colors.indigo }]}>AI Tutor</Text>
                    </TouchableOpacity>
                  )}

                  {Boolean(item.access_key) && (
                    <TouchableOpacity
                      onPress={async () => {
                        await Clipboard.setStringAsync(item.access_key || '');
                        Alert.alert('Access Key Copied', `Key: ${item.access_key}`);
                      }}
                      style={[styles.iconAction, { backgroundColor: colors.surfaceMuted }]}
                    >
                      <Ionicons name="key-outline" size={16} color={colors.textSecondary} />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="school-outline"
              title="No enrolled courses yet"
              subtitle="Explore our courses and start learning today."
              actionLabel="Browse Courses"
              onAction={() => router.push('/(tabs)/courses')}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { padding: 16, borderBottomWidth: 1, gap: 2 },
  heading: { fontSize: 22, fontWeight: '900' },
  sub: { fontSize: 12.5, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, gap: 14, paddingBottom: 32 },
  card: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 12 },
  topRow: { flexDirection: 'row', gap: 12 },
  thumb: { width: 92, height: 64, borderRadius: 12 },
  title: { fontSize: 14.5, fontWeight: '800', lineHeight: 20 },
  meta: { fontSize: 12, fontWeight: '600' },
  progressWrap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progressTrack: { flex: 1, height: 7, borderRadius: 99, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 99 },
  pctText: { fontSize: 12, fontWeight: '900', minWidth: 34, textAlign: 'right' },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  primaryBtn: {
    flex: 1,
    height: 40,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: { fontSize: 13, fontWeight: '800' },
  secondaryBtn: {
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  secondaryBtnText: { fontSize: 12.5, fontWeight: '800' },
  iconAction: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
