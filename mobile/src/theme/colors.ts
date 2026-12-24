export interface AppPalette {
  mode: 'light' | 'dark';
  bg: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  indigo: string;
  indigoSoft: string;
  amber: string;
  amberSoft: string;
  emerald: string;
  emeraldSoft: string;
  rose: string;
  roseSoft: string;
  tabBar: string;
  tabBarBorder: string;
}

export const LIGHT_PALETTE: AppPalette = {
  mode: 'light',
  bg: '#f8fafc',
  surface: '#ffffff',
  surfaceElevated: '#ffffff',
  surfaceMuted: '#f1f5f9',
  border: '#e2e8f0',
  text: '#0f172a',
  textSecondary: '#334155',
  textMuted: '#64748b',
  primary: '#0284c7',
  primarySoft: '#e0f2fe',
  indigo: '#4f46e5',
  indigoSoft: '#eef2ff',
  amber: '#d97706',
  amberSoft: '#fef3c7',
  emerald: '#059669',
  emeraldSoft: '#d1fae5',
  rose: '#e11d48',
  roseSoft: '#ffe4e6',
  tabBar: '#ffffff',
  tabBarBorder: '#e2e8f0',
};

export const DARK_PALETTE: AppPalette = {
  mode: 'dark',
  bg: '#020617',
  surface: '#0f172a',
  surfaceElevated: '#1e293b',
  surfaceMuted: '#1e293b',
  border: '#1e293b',
  text: '#f8fafc',
  textSecondary: '#cbd5e1',
  textMuted: '#94a3b8',
  primary: '#38bdf8',
  primarySoft: 'rgba(56, 189, 248, 0.14)',
  indigo: '#818cf8',
  indigoSoft: 'rgba(129, 140, 248, 0.16)',
  amber: '#fbbf24',
  amberSoft: 'rgba(251, 191, 36, 0.15)',
  emerald: '#34d399',
  emeraldSoft: 'rgba(52, 211, 153, 0.15)',
  rose: '#fb7185',
  roseSoft: 'rgba(251, 113, 133, 0.15)',
  tabBar: '#0f172a',
  tabBarBorder: '#1e293b',
};
