import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  clearAllOfflineItems,
  deleteOfflineItem,
  downloadDirectVideo,
  downloadMaterialFile,
  downloadVdoCipherLesson,
  isVdoCipherNativeSdkAvailable,
  loadOfflineItems,
  OfflineItem,
  openOfflineMaterial,
} from '../services/offlineManager';

interface OfflineContextType {
  items: OfflineItem[];
  progressMap: Record<string, number>;
  totalBytes: number;
  vdoNativeReady: boolean;
  isDownloaded: (id: string) => boolean;
  getOfflineItem: (id: string) => OfflineItem | undefined;
  downloadLessonVideo: (params: {
    courseId: number;
    courseTitle: string;
    lessonId: number;
    lessonTitle: string;
    videoUrl?: string | null;
    isVdoCipher: boolean;
  }) => Promise<{ ok: boolean; requiresNativeBuild?: boolean; message: string }>;
  downloadAttachment: (params: {
    attachmentId: number;
    fileName: string;
    fileType: string;
    courseId: number;
    courseTitle: string;
    lessonId: number;
    lessonTitle: string;
    token?: string | null;
  }) => Promise<{ ok: boolean; message: string }>;
  openMaterial: (item: OfflineItem) => Promise<void>;
  removeDownload: (id: string) => Promise<void>;
  clearAll: () => Promise<void>;
  refreshDownloads: () => Promise<void>;
}

const OfflineContext = createContext<OfflineContextType | undefined>(undefined);

export const OfflineProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<OfflineItem[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const vdoNativeReady = isVdoCipherNativeSdkAvailable();

  const refreshDownloads = useCallback(async () => {
    const loaded = await loadOfflineItems();
    setItems(loaded);
  }, []);

  useEffect(() => {
    refreshDownloads();
  }, [refreshDownloads]);

  const setProgress = (id: string, pct: number | null) => {
    setProgressMap((prev) => {
      const next = { ...prev };
      if (pct === null) delete next[id];
      else next[id] = pct;
      return next;
    });
  };

  const downloadLessonVideo: OfflineContextType['downloadLessonVideo'] = async (params) => {
    const key = `lesson:${params.lessonId}`;
    setProgress(key, 1);
    try {
      if (params.isVdoCipher) {
        const res = await downloadVdoCipherLesson({
          courseId: params.courseId,
          courseTitle: params.courseTitle,
          lessonId: params.lessonId,
          lessonTitle: params.lessonTitle,
          onProgress: (pct) => setProgress(key, pct),
        });
        if (res.ok) {
          await refreshDownloads();
        }
        return {
          ok: res.ok,
          requiresNativeBuild: res.requiresNativeBuild,
          message: res.message,
        };
      }

      const rawUrl = (params.videoUrl || '').trim();
      if (!/\.(mp4|webm|m4v)(\?|$)/i.test(rawUrl)) {
        return {
          ok: false,
          message:
            'Only VdoCipher DRM videos (in standalone app build) and direct MP4 videos can be saved offline. YouTube videos stream online only.',
        };
      }

      await downloadDirectVideo({
        courseId: params.courseId,
        courseTitle: params.courseTitle,
        lessonId: params.lessonId,
        lessonTitle: params.lessonTitle,
        videoUrl: rawUrl,
        onProgress: (pct) => setProgress(key, pct),
      });
      await refreshDownloads();
      return { ok: true, message: 'Video saved for offline playback!' };
    } catch (err: any) {
      return {
        ok: false,
        message: err?.response?.data?.message || err?.message || 'Could not download video.',
      };
    } finally {
      setProgress(key, null);
    }
  };

  const downloadAttachment: OfflineContextType['downloadAttachment'] = async (params) => {
    const key = `attachment:${params.attachmentId}`;
    setProgress(key, 1);
    try {
      await downloadMaterialFile({
        ...params,
        onProgress: (pct) => setProgress(key, pct),
      });
      await refreshDownloads();
      return { ok: true, message: 'Study material saved offline!' };
    } catch (err: any) {
      return {
        ok: false,
        message: err?.response?.data?.message || err?.message || 'Could not save study material.',
      };
    } finally {
      setProgress(key, null);
    }
  };

  const removeDownload = async (id: string) => {
    const next = await deleteOfflineItem(id);
    setItems(next);
  };

  const clearAll = async () => {
    await clearAllOfflineItems();
    setItems([]);
  };

  const totalBytes = useMemo(
    () => items.reduce((sum, item) => sum + Number(item.sizeBytes || 0), 0),
    [items]
  );

  const isDownloaded = useCallback(
    (id: string) => items.some((i) => i.id === id),
    [items]
  );

  const getOfflineItem = useCallback(
    (id: string) => items.find((i) => i.id === id),
    [items]
  );

  return (
    <OfflineContext.Provider
      value={{
        items,
        progressMap,
        totalBytes,
        vdoNativeReady,
        isDownloaded,
        getOfflineItem,
        downloadLessonVideo,
        downloadAttachment,
        openMaterial: openOfflineMaterial,
        removeDownload,
        clearAll,
        refreshDownloads,
      }}
    >
      {children}
    </OfflineContext.Provider>
  );
};

export const useOffline = () => {
  const ctx = useContext(OfflineContext);
  if (!ctx) throw new Error('useOffline must be used inside OfflineProvider');
  return ctx;
};
