import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Alert,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../src/context/ThemeContext';
import { useOffline } from '../src/context/OfflineContext';
import { formatFileSize, OfflineItem } from '../src/services/offlineManager';
import { EmptyState } from '../src/components/EmptyState';

export default function DownloadsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { items, totalBytes, vdoNativeReady, openMaterial, removeDownload, clearAll } = useOffline();
  const [filter, setFilter] = useState<'all' | 'videos' | 'materials'>('all');

  const filtered = useMemo(() => {
    if (filter === 'videos') return items.filter((i) => i.kind !== 'material');
    if (filter === 'materials') return items.filter((i) => i.kind === 'material');
    return items;
  }, [items, filter]);

  const handleOpenItem = async (item: OfflineItem) => {
    if (item.kind === 'material') {
      await openMaterial(item);
      return;
    }
    router.push({
      pathname: `/learning/${item.courseId}` as any,
      params: {
        lessonId: String(item.lessonId),
        offlineUri: item.localUri || '',
      },
    });
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.bg }]}>
      {/* Storage + DRM Status Header */}
      <View style={[styles.headerCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.rowBetween}>
          <View style={styles.rowLeft}>
            <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name="cloud-download" size={20} color={colors.primary} />
            </View>
            <View>
              <Text style={[styles.storageTitle, { color: colors.text }]}>
                Offline Library ({items.length})
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                Used Storage: {formatFileSize(totalBytes)} (Private App Sandbox)
              </Text>
            </View>
          </View>

          {items.length > 0 && (
            <TouchableOpacity
              onPress={() =>
                Alert.alert('Clear All Downloads?', 'All offline videos and lecture sheets will be removed.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Clear All', style: 'destructive', onPress: () => clearAll() },
                ])
              }
              style={[styles.clearBtn, { backgroundColor: colors.roseSoft }]}
            >
              <Text style={{ color: colors.rose, fontSize: 11.5, fontWeight: '800' }}>Clear All</Text>
            </TouchableOpacity>
          )}
        </View>

        <View
          style={[
            styles.drmBanner,
            { backgroundColor: vdoNativeReady ? colors.emeraldSoft : colors.amberSoft },
          ]}
        >
          <Ionicons
            name={vdoNativeReady ? 'shield-checkmark' : 'information-circle'}
            size={16}
            color={vdoNativeReady ? colors.emerald : colors.amber}
          />
          <Text
            style={{
              flex: 1,
              fontSize: 11.5,
              fontWeight: '700',
              color: vdoNativeReady ? colors.emerald : colors.amber,
            }}
          >
            {vdoNativeReady
              ? 'VdoCipher Encrypted DRM Offline Mode Active (Anti-Piracy Protected)'
              : 'PDF & MP4 offline downloads active here. VdoCipher encrypted DRM offline activates in your EAS .apk/.ipa build.'}
          </Text>
        </View>

        {/* Filter Pills */}
        <View style={[styles.segment, { backgroundColor: colors.surfaceMuted }]}>
          {[
            { key: 'all', label: 'All' },
            { key: 'videos', label: 'Videos' },
            { key: 'materials', label: 'PDF / Notes' },
          ].map((f) => {
            const active = filter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                onPress={() => setFilter(f.key as any)}
                style={[styles.segBtn, active && { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: active ? '#fff' : colors.textSecondary, fontSize: 12, fontWeight: '800' }}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={[styles.itemCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <TouchableOpacity
              onPress={() => handleOpenItem(item)}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}
            >
              <View
                style={[
                  styles.itemIcon,
                  {
                    backgroundColor:
                      item.kind === 'material' ? colors.indigoSoft : colors.emeraldSoft,
                  },
                ]}
              >
                <Ionicons
                  name={item.kind === 'material' ? 'document-text' : 'play-circle'}
                  size={22}
                  color={item.kind === 'material' ? colors.indigo : colors.emerald}
                />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.itemTitle, { color: colors.text }]} numberOfLines={2}>
                  {item.title}
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 11.5 }} numberOfLines={1}>
                  {item.courseTitle} • {formatFileSize(item.sizeBytes)}
                </Text>
                {item.expiresAt && (
                  <Text style={{ color: colors.amber, fontSize: 10.5, fontWeight: '700' }}>
                    DRM Valid Until: {new Date(item.expiresAt).toLocaleDateString()}
                  </Text>
                )}
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() =>
                Alert.alert('Remove Offline Copy?', `Delete "${item.title}" from device storage?`, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => removeDownload(item.id) },
                ])
              }
              style={{ padding: 8 }}
            >
              <Ionicons name="trash-outline" size={18} color={colors.rose} />
            </TouchableOpacity>
          </View>
        )}
        ListEmptyComponent={
          <EmptyState
            icon="cloud-download-outline"
            title="No offline downloads yet"
            subtitle="Open any enrolled class and tap Download Offline to save videos or PDF lecture sheets for watching without internet."
            actionLabel="Go to My Learning"
            onAction={() => router.push('/(tabs)/my-courses')}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  headerCard: { margin: 16, marginBottom: 4, borderRadius: 18, borderWidth: 1, padding: 14, gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  storageTitle: { fontSize: 15, fontWeight: '900' },
  clearBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9 },
  drmBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
  },
  segment: { flexDirection: 'row', borderRadius: 11, padding: 3, gap: 4 },
  segBtn: { flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  list: { padding: 16, gap: 10, paddingBottom: 32 },
  itemCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  itemIcon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  itemTitle: { fontSize: 13.5, fontWeight: '800' },
});
