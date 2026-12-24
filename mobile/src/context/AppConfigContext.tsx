import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiClient } from '../api/client';
import { Category, Course, CourseBundle, Instructor, PageBlock, WebsiteSettings } from '../types';

const CONFIG_CACHE_KEY = 'novonex_live_app_config_v1';

interface HomeDataSnapshot {
  settings: WebsiteSettings | null;
  homeBlocks: PageBlock[];
  courses: Course[];
  bundles: CourseBundle[];
  categories: Category[];
  teachers: Instructor[];
  lastSyncedAt: string | null;
}

interface AppConfigContextType extends HomeDataSnapshot {
  isSyncing: boolean;
  syncFromBackend: () => Promise<void>;
}

const defaultSnapshot: HomeDataSnapshot = {
  settings: null,
  homeBlocks: [],
  courses: [],
  bundles: [],
  categories: [],
  teachers: [],
  lastSyncedAt: null,
};

const AppConfigContext = createContext<AppConfigContextType | undefined>(undefined);

/**
 * Auto-Sync Engine:
 * Pulls live settings, Home Page Builder blocks (including Hero + Hero Discount Countdown),
 * courses, bundles, categories & featured teachers directly from nexcourses.com/api
 * on app launch, foreground resume, and pull-to-refresh.
 * Any backend change automatically reflects in Android & iOS without rebuilding the app!
 */
export const AppConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [snapshot, setSnapshot] = useState<HomeDataSnapshot>(defaultSnapshot);
  const [isSyncing, setIsSyncing] = useState<boolean>(true);

  const syncFromBackend = useCallback(async () => {
    setIsSyncing(true);
    try {
      const [settingsRes, homeRes, coursesRes, bundlesRes, catsRes, teachersRes] =
        await Promise.allSettled([
          apiClient.get('/settings'),
          apiClient.get('/pages/home'),
          apiClient.get('/courses?per_page=12&sort=best_selling'),
          apiClient.get('/bundles/featured'),
          apiClient.get('/categories'),
          apiClient.get('/teachers/featured'),
        ]);

      setSnapshot((prev) => {
        const next: HomeDataSnapshot = {
          settings:
            settingsRes.status === 'fulfilled'
              ? settingsRes.value.data?.settings || settingsRes.value.data || prev.settings
              : prev.settings,
          homeBlocks:
            homeRes.status === 'fulfilled' && Array.isArray(homeRes.value.data?.page?.blocks)
              ? homeRes.value.data.page.blocks
              : prev.homeBlocks,
          courses:
            coursesRes.status === 'fulfilled'
              ? coursesRes.value.data?.data || []
              : prev.courses,
          bundles:
            bundlesRes.status === 'fulfilled'
              ? bundlesRes.value.data?.bundles || bundlesRes.value.data?.data || []
              : prev.bundles,
          categories:
            catsRes.status === 'fulfilled'
              ? (Array.isArray(catsRes.value.data) ? catsRes.value.data : []).filter(
                  (c: Category) => c.slug !== 'free-courses' && c.slug !== 'paid-courses'
                )
              : prev.categories,
          teachers:
            teachersRes.status === 'fulfilled'
              ? teachersRes.value.data?.data || teachersRes.value.data?.teachers || []
              : prev.teachers,
          lastSyncedAt: new Date().toISOString(),
        };

        AsyncStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    } finally {
      setIsSyncing(false);
    }
  }, []);

  // Load cached snapshot instantly for zero-flicker cold start, then live-sync
  useEffect(() => {
    (async () => {
      try {
        const cached = await AsyncStorage.getItem(CONFIG_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as HomeDataSnapshot;
          if (parsed && typeof parsed === 'object') {
            setSnapshot((prev) => ({ ...prev, ...parsed }));
          }
        }
      } catch {}
      syncFromBackend();
    })();
  }, [syncFromBackend]);

  // Auto-sync whenever student returns to the app from background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') {
        syncFromBackend();
      }
    });
    return () => sub.remove();
  }, [syncFromBackend]);

  return (
    <AppConfigContext.Provider value={{ ...snapshot, isSyncing, syncFromBackend }}>
      {children}
    </AppConfigContext.Provider>
  );
};

export const useAppConfig = () => {
  const ctx = useContext(AppConfigContext);
  if (!ctx) throw new Error('useAppConfig must be used inside AppConfigProvider');
  return ctx;
};
