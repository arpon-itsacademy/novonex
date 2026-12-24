import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiClient, setClientAuthToken, setUnauthorizedHandler } from '../api/client';
import { User } from '../types';

const TOKEN_KEY = 'novonex_auth_token';
const USER_KEY = 'novonex_auth_user';

async function saveSecureToken(token: string | null) {
  if (Platform.OS === 'web') {
    if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
    else await AsyncStorage.removeItem(TOKEN_KEY);
    return;
  }
  if (token) {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
}

async function readSecureToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return AsyncStorage.getItem(TOKEN_KEY);
  }
  return SecureStore.getItemAsync(TOKEN_KEY);
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  loginWithCredentials: (phone: string, password: string) => Promise<void>;
  setSession: (token: string, user: User) => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = useCallback(async () => {
    setClientAuthToken(null);
    setToken(null);
    setUser(null);
    await saveSecureToken(null).catch(() => {});
    await AsyncStorage.removeItem(USER_KEY).catch(() => {});
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await apiClient.get('/auth/me');
      if (data?.user) {
        setUser(data.user);
        await AsyncStorage.setItem(USER_KEY, JSON.stringify(data.user)).catch(() => {});
      }
    } catch {
      // handled by interceptor if 401
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [savedToken, savedUserRaw] = await Promise.all([
          readSecureToken(),
          AsyncStorage.getItem(USER_KEY),
        ]);
        if (!mounted) return;
        if (savedUserRaw) {
          try {
            setUser(JSON.parse(savedUserRaw));
          } catch {}
        }
        if (savedToken) {
          setClientAuthToken(savedToken);
          setToken(savedToken);
          await refreshUser();
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshUser]);

  const setSession = async (newToken: string, newUser: User) => {
    setClientAuthToken(newToken);
    setToken(newToken);
    setUser(newUser);
    await saveSecureToken(newToken);
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(newUser));
  };

  const loginWithCredentials = async (phone: string, password: string) => {
    const { data } = await apiClient.post('/auth/login', { phone, password });
    await setSession(data.token, data.user);
  };

  const logout = async () => {
    try {
      if (token) {
        await apiClient.post('/auth/logout');
      }
    } catch {
      // ignore network failure on logout
    } finally {
      await clearSession();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        loginWithCredentials,
        setSession,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
