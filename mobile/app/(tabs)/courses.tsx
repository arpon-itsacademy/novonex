import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { apiClient } from '../../src/api/client';
import { Course } from '../../src/types';
import { useTheme } from '../../src/context/ThemeContext';
import { useAppConfig } from '../../src/context/AppConfigContext';
import { CourseCard } from '../../src/components/CourseCard';
import { EmptyState } from '../../src/components/EmptyState';

export default function CoursesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: string }>();
  const { colors } = useTheme();
  const { categories } = useAppConfig();

  const [courses, setCourses] = useState<Course[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(params.category || 'all');
  const [sort, setSort] = useState<'best_selling' | 'latest' | 'price_low' | 'price_high'>('best_selling');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (params.category) {
      setSelectedCategory(params.category);
    }
  }, [params.category]);

  const loadCourses = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const query: Record<string, any> = { per_page: 30, sort };
        if (search.trim()) query.search = search.trim();
        if (selectedCategory && selectedCategory !== 'all') query.category = selectedCategory;
        const { data } = await apiClient.get('/courses', { params: query });
        setCourses(data?.data || []);
      } catch {
        setCourses([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [search, selectedCategory, sort]
  );

  useEffect(() => {
    const t = setTimeout(() => loadCourses(false), 250);
    return () => clearTimeout(t);
  }, [loadCourses]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Text style={[styles.heading, { color: colors.text }]}>Explore Courses</Text>
        <View style={[styles.searchBox, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search courses..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
            returnKeyType="search"
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Category Filter Pills */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
          <TouchableOpacity
            onPress={() => setSelectedCategory('all')}
            style={[
              styles.pill,
              {
                backgroundColor: selectedCategory === 'all' ? colors.primary : colors.surfaceMuted,
              },
            ]}
          >
            <Text style={[styles.pillText, { color: selectedCategory === 'all' ? '#fff' : colors.text }]}>
              All Courses
            </Text>
          </TouchableOpacity>
          {categories.map((cat) => {
            const active = selectedCategory === cat.slug;
            return (
              <TouchableOpacity
                key={cat.id}
                onPress={() => setSelectedCategory(cat.slug)}
                style={[
                  styles.pill,
                  { backgroundColor: active ? colors.primary : colors.surfaceMuted },
                ]}
              >
                <Text style={[styles.pillText, { color: active ? '#fff' : colors.text }]}>
                  {cat.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Sort Pills */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
          {[
            { key: 'best_selling', label: 'Popular' },
            { key: 'latest', label: 'Newest' },
            { key: 'price_low', label: 'Price: Low' },
            { key: 'price_high', label: 'Price: High' },
          ].map((item) => {
            const active = sort === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                onPress={() => setSort(item.key as any)}
                style={[
                  styles.sortPill,
                  {
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? colors.primarySoft : 'transparent',
                  },
                ]}
              >
                <Text style={[styles.sortText, { color: active ? colors.primary : colors.textMuted }]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={courses}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadCourses(true)} tintColor={colors.primary} />
          }
          renderItem={({ item }) => (
            <CourseCard
              course={item}
              onPress={() => router.push(`/course/${item.slug}` as any)}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="book-outline"
              title="No courses found"
              subtitle="Try a different keyword or clear the category filter."
              actionLabel="Reset Filters"
              onAction={() => {
                setSearch('');
                setSelectedCategory('all');
              }}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { padding: 16, gap: 10, borderBottomWidth: 1 },
  heading: { fontSize: 22, fontWeight: '900', letterSpacing: -0.3 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 13,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 14, fontWeight: '500' },
  pillRow: { gap: 8, paddingVertical: 2 },
  pill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999 },
  pillText: { fontSize: 12.5, fontWeight: '700' },
  sortPill: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 10, borderWidth: 1 },
  sortText: { fontSize: 11.5, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 16, gap: 14, paddingBottom: 32 },
});
