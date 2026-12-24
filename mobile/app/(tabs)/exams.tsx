import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { apiClient } from '../../src/api/client';
import { ExamItem, RoutineEvent } from '../../src/types';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';
import { EmptyState } from '../../src/components/EmptyState';

export default function ExamsAndRoutineScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();

  const [tab, setTab] = useState<'exams' | 'routine'>('exams');
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [routine, setRoutine] = useState<RoutineEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (!user) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const [examsRes, routineRes] = await Promise.allSettled([
          apiClient.get('/student/exams/available'),
          apiClient.get('/student/routine'),
        ]);
        if (examsRes.status === 'fulfilled') {
          const d = examsRes.value.data;
          setExams(Array.isArray(d) ? d : d?.exams || d?.data || []);
        }
        if (routineRes.status === 'fulfilled') {
          const d = routineRes.value.data;
          setRoutine(d?.events || d?.data || []);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  if (!user) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
        <View style={{ padding: 16 }}>
          <Text style={[styles.heading, { color: colors.text }]}>Exams & Routine</Text>
          <EmptyState
            icon="document-text-outline"
            title="Sign in for Exams & Routine"
            subtitle="Take live model tests, check merit rankings, and view your class schedule."
            actionLabel="Sign In"
            onAction={() => router.push('/auth/login')}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Text style={[styles.heading, { color: colors.text }]}>Exams & Routine</Text>
        <View style={[styles.segment, { backgroundColor: colors.surfaceMuted }]}>
          {[
            { key: 'exams', label: `Online Exams (${exams.length})` },
            { key: 'routine', label: `Routine (${routine.length})` },
          ].map((item) => {
            const active = tab === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                onPress={() => setTab(item.key as any)}
                style={[styles.segBtn, active && { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.segText, { color: active ? '#fff' : colors.textSecondary }]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : tab === 'exams' ? (
        <FlatList
          data={exams}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={colors.primary} />
          }
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={2}>
                  {item.title}
                </Text>
                {item.exam_type === 'live' && (
                  <View style={[styles.liveBadge, { backgroundColor: colors.roseSoft }]}>
                    <Text style={{ color: colors.rose, fontSize: 10, fontWeight: '900' }}>LIVE</Text>
                  </View>
                )}
              </View>

              {item.course?.title && (
                <Text style={[styles.subText, { color: colors.primary }]} numberOfLines={1}>
                  {item.course.title}
                </Text>
              )}

              <View style={styles.metaRow}>
                <Text style={[styles.metaItem, { color: colors.textMuted }]}>
                  ⏱ {item.duration_minutes} mins
                </Text>
                <Text style={[styles.metaItem, { color: colors.textMuted }]}>
                  🏆 {item.total_marks} marks
                </Text>
                {item.has_negative_marking && (
                  <Text style={[styles.metaItem, { color: colors.rose }]}>
                    -{item.negative_marks} neg
                  </Text>
                )}
              </View>

              <TouchableOpacity
                onPress={() => router.push(`/exam/${item.id}` as any)}
                style={[styles.startBtn, { backgroundColor: colors.indigo }]}
              >
                <Ionicons name="play-outline" size={16} color="#fff" />
                <Text style={styles.startBtnText}>
                  {item.my_submission ? 'View / Retake Exam' : 'Start Exam'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="clipboard-outline"
              title="No exams available right now"
              subtitle="When your enrolled courses publish new exams, they will appear here automatically."
            />
          }
        />
      ) : (
        <FlatList
          data={routine}
          keyExtractor={(item, idx) => `${item.type}-${item.id}-${idx}`}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={colors.primary} />
          }
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <View style={[styles.typeBadge, { backgroundColor: item.is_live ? colors.roseSoft : colors.primarySoft }]}>
                  <Text style={{ color: item.is_live ? colors.rose : colors.primary, fontSize: 10.5, fontWeight: '900' }}>
                    {item.is_live ? '● LIVE NOW' : item.type_label || 'SCHEDULED'}
                  </Text>
                </View>
                <Text style={{ color: colors.textMuted, fontSize: 11.5, fontWeight: '700' }}>
                  {item.date || ''}
                </Text>
              </View>
              <Text style={[styles.cardTitle, { color: colors.text }]}>{item.title}</Text>
              {item.course_title && (
                <Text style={[styles.subText, { color: colors.textSecondary }]}>{item.course_title}</Text>
              )}
              {item.time_display && (
                <Text style={{ color: colors.amber, fontSize: 12, fontWeight: '800' }}>
                  🕐 {item.time_display}
                </Text>
              )}
            </View>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="calendar-outline"
              title="No upcoming routine events"
              subtitle="Live classes and live exams from your enrolled courses appear here automatically."
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { padding: 16, gap: 12, borderBottomWidth: 1 },
  heading: { fontSize: 22, fontWeight: '900' },
  segment: { flexDirection: 'row', borderRadius: 12, padding: 4, gap: 4 },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  segText: { fontSize: 12.5, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, gap: 12, paddingBottom: 32 },
  card: { borderRadius: 18, borderWidth: 1, padding: 15, gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: '800', flex: 1 },
  liveBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  typeBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  subText: { fontSize: 12.5, fontWeight: '700' },
  metaRow: { flexDirection: 'row', gap: 14, marginTop: 2 },
  metaItem: { fontSize: 12, fontWeight: '600' },
  startBtn: {
    marginTop: 4,
    height: 40,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  startBtnText: { color: '#fff', fontSize: 13, fontWeight: '800' },
});
