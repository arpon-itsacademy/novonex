import axios from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  apiBaseUrl?: string;
  siteUrl?: string;
};

export const SITE_URL = (extra.siteUrl || 'https://nexcourses.com').replace(/\/+$/, '');
export const API_BASE_URL = (extra.apiBaseUrl || `${SITE_URL}/api`).replace(/\/+$/, '');

let authTokenMemory: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export const setClientAuthToken = (token: string | null) => {
  authTokenMemory = token;
};

export const setUnauthorizedHandler = (handler: (() => void) | null) => {
  unauthorizedHandler = handler;
};

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Client-Platform': `NovoNex-Mobile-${Platform.OS}`,
  },
});

apiClient.interceptors.request.use((config) => {
  if (authTokenMemory) {
    config.headers.Authorization = `Bearer ${authTokenMemory}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401 && authTokenMemory && unauthorizedHandler) {
      unauthorizedHandler();
    }
    return Promise.reject(error);
  }
);

export const resolveMediaUrl = (url?: string | null): string | null => {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${SITE_URL}${cleanPath}`;
};

export const formatBDT = (amount: number | string | null | undefined): string => {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return '৳0';
  return `৳${num.toLocaleString('en-BD', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
};

export const getEffectivePrice = (price: number, salePrice?: number | null): number => {
  if (salePrice !== null && salePrice !== undefined && Number(salePrice) >= 0 && Number(salePrice) < Number(price)) {
    return Number(salePrice);
  }
  return Number(price || 0);
};
