import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, DownloadTask, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { NativeModules, Platform } from 'react-native';
import { apiClient, SITE_URL } from '../api/client';

const OFFLINE_STORAGE_KEY = 'novonex_offline_items_v1';

export type OfflineItemKind = 'vdocipher' | 'video_mp4' | 'material';

export interface OfflineItem {
  id: string; // e.g. "lesson:123" or "attachment:456"
  kind: OfflineItemKind;
  courseId: number;
  courseTitle: string;
  lessonId: number;
  lessonTitle: string;
  title: string;
  localUri?: string;
  vdoMediaId?: string;
  fileType?: string;
  sizeBytes: number;
  downloadedAt: string;
  expiresAt?: string | null;
}

/**
 * Checks whether the native VdoCipher DRM SDK (`vdocipher-rn-bridge`) is compiled into this binary.
 * Returns false in Expo Go (managed JS preview) and true in native EAS `.apk`/`.aab`/`.ipa` builds.
 */
export function isVdoCipherNativeSdkAvailable(): boolean {
  if (Platform.OS === 'web') return false;
  return Boolean(NativeModules?.VdoCipherBridge || NativeModules?.VdoDownloadManager);
}

function getOfflineDir(): Directory {
  const dir = new Directory(Paths.document, 'novonex_offline');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
}

export async function loadOfflineItems(): Promise<OfflineItem[]> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveOfflineItems(items: OfflineItem[]): Promise<void> {
  await AsyncStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(items));
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Request an offline VdoCipher DRM license from the backend (`/vdocipher-otp?offline=1`)
 * and enqueue encrypted DRM offline download when native SDK is present.
 */
export async function downloadVdoCipherLesson(params: {
  courseId: number;
  courseTitle: string;
  lessonId: number;
  lessonTitle: string;
  onProgress?: (pct: number) => void;
}): Promise<{ ok: boolean; requiresNativeBuild?: boolean; message: string; item?: OfflineItem }> {
  // Always validate offline license authorization with backend first
  const { data } = await apiClient.get(`/learning/lessons/${params.lessonId}/vdocipher-otp?offline=1`);

  if (!isVdoCipherNativeSdkAvailable()) {
    return {
      ok: false,
      requiresNativeBuild: true,
      message:
        'VdoCipher DRM Offline license is ready on your backend! Encrypted offline video downloads work inside your standalone Android (.apk/.aab) or iOS (.ipa) EAS build (not in Expo Go). You can still download PDF lecture sheets and direct MP4 videos offline right now.',
    };
  }

  // Native EAS build path: hand off OTP + playbackInfo to native VdoCipher DownloadManager
  const nativeBridge = NativeModules.VdoDownloadManager || NativeModules.VdoCipherBridge;
  params.onProgress?.(10);

  if (typeof nativeBridge?.enqueueDownload === 'function') {
    await nativeBridge.enqueueDownload({
      otp: data.otp,
      playbackInfo: data.playbackInfo,
      mediaId: data.videoId,
    });
  }

  params.onProgress?.(100);

  const newItem: OfflineItem = {
    id: `lesson:${params.lessonId}`,
    kind: 'vdocipher',
    courseId: params.courseId,
    courseTitle: params.courseTitle,
    lessonId: params.lessonId,
    lessonTitle: params.lessonTitle,
    title: params.lessonTitle,
    vdoMediaId: data.videoId,
    sizeBytes: 0,
    downloadedAt: new Date().toISOString(),
    expiresAt: data.expiresAt || null,
  };

  const existing = await loadOfflineItems();
  const next = [newItem, ...existing.filter((i) => i.id !== newItem.id)];
  await saveOfflineItems(next);

  return {
    ok: true,
    message: 'Encrypted VdoCipher offline download queued.',
    item: newItem,
  };
}

/**
 * Download a direct MP4/WebM video into the app's private offline sandbox.
 */
export async function downloadDirectVideo(params: {
  courseId: number;
  courseTitle: string;
  lessonId: number;
  lessonTitle: string;
  videoUrl: string;
  onProgress?: (pct: number) => void;
}): Promise<OfflineItem> {
  const dir = getOfflineDir();
  const extMatch = params.videoUrl.match(/\.(mp4|webm|m4v)(\?|$)/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'mp4';
  const destFile = new File(dir, `lesson_${params.lessonId}.${ext}`);
  if (destFile.exists) {
    destFile.delete();
  }

  const task = new DownloadTask(params.videoUrl, destFile);
  const sub = task.addListener('progress', (prog) => {
    if (prog.totalBytes > 0) {
      const pct = Math.min(100, Math.round((prog.bytesWritten / prog.totalBytes) * 100));
      params.onProgress?.(pct);
    }
  });

  try {
    await task.downloadAsync();
  } finally {
    sub.remove();
    task.release();
  }

  const sizeBytes = destFile.exists ? Number(destFile.size || 0) : 0;

  const newItem: OfflineItem = {
    id: `lesson:${params.lessonId}`,
    kind: 'video_mp4',
    courseId: params.courseId,
    courseTitle: params.courseTitle,
    lessonId: params.lessonId,
    lessonTitle: params.lessonTitle,
    title: params.lessonTitle,
    localUri: destFile.uri,
    fileType: ext,
    sizeBytes,
    downloadedAt: new Date().toISOString(),
  };

  const existing = await loadOfflineItems();
  const next = [newItem, ...existing.filter((i) => i.id !== newItem.id)];
  await saveOfflineItems(next);

  return newItem;
}

/**
 * Download a lesson PDF / lecture sheet attachment into private offline storage.
 */
export async function downloadMaterialFile(params: {
  attachmentId: number;
  fileName: string;
  fileType: string;
  courseId: number;
  courseTitle: string;
  lessonId: number;
  lessonTitle: string;
  token?: string | null;
  onProgress?: (pct: number) => void;
}): Promise<OfflineItem> {
  const dir = getOfflineDir();
  const safeName = sanitizeFileName(params.fileName || `material_${params.attachmentId}.pdf`);
  const destFile = new File(dir, `att_${params.attachmentId}_${safeName}`);
  if (destFile.exists) {
    destFile.delete();
  }

  const downloadUrl = `${SITE_URL}/api/learning/attachments/${params.attachmentId}/download${
    params.token ? `?token=${encodeURIComponent(params.token)}` : ''
  }`;

  const task = new DownloadTask(downloadUrl, destFile, {
    headers: params.token ? { Authorization: `Bearer ${params.token}` } : undefined,
  });

  const sub = task.addListener('progress', (prog) => {
    if (prog.totalBytes > 0) {
      const pct = Math.min(100, Math.round((prog.bytesWritten / prog.totalBytes) * 100));
      params.onProgress?.(pct);
    }
  });

  try {
    await task.downloadAsync();
  } finally {
    sub.remove();
    task.release();
  }

  const sizeBytes = destFile.exists ? Number(destFile.size || 0) : 0;

  const newItem: OfflineItem = {
    id: `attachment:${params.attachmentId}`,
    kind: 'material',
    courseId: params.courseId,
    courseTitle: params.courseTitle,
    lessonId: params.lessonId,
    lessonTitle: params.lessonTitle,
    title: params.fileName,
    localUri: destFile.uri,
    fileType: params.fileType,
    sizeBytes,
    downloadedAt: new Date().toISOString(),
  };

  const existing = await loadOfflineItems();
  const next = [newItem, ...existing.filter((i) => i.id !== newItem.id)];
  await saveOfflineItems(next);

  return newItem;
}

export async function openOfflineMaterial(item: OfflineItem): Promise<void> {
  if (!item.localUri) return;
  try {
    const file = new File(item.localUri);
    if (file.exists && (await File.canPreview(file))) {
      await File.preview(file, { title: item.title });
      return;
    }
  } catch {
    // Fallback to native share/open sheet
  }
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(item.localUri, { dialogTitle: item.title });
  }
}

export async function deleteOfflineItem(id: string): Promise<OfflineItem[]> {
  const existing = await loadOfflineItems();
  const target = existing.find((i) => i.id === id);

  if (target?.localUri) {
    try {
      const file = new File(target.localUri);
      if (file.exists) {
        file.delete();
      }
    } catch {}
  }

  if (target?.kind === 'vdocipher' && target.vdoMediaId && isVdoCipherNativeSdkAvailable()) {
    try {
      const nativeBridge = NativeModules.VdoDownloadManager || NativeModules.VdoCipherBridge;
      await nativeBridge?.removeDownload?.(target.vdoMediaId);
    } catch {}
  }

  const next = existing.filter((i) => i.id !== id);
  await saveOfflineItems(next);
  return next;
}

export async function clearAllOfflineItems(): Promise<void> {
  try {
    const dir = new Directory(Paths.document, 'novonex_offline');
    if (dir.exists) {
      dir.delete();
    }
  } catch {}
  await saveOfflineItems([]);
}
