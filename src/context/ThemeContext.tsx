import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type ZunetTheme = 'vermelho' | 'escuro' | 'claro';

export const GLOBAL_THEME_STORAGE_KEY = 'zunet_global_theme_v1';
const LEGACY_HEADER_THEME_STORAGE_KEY = 'zunet_header_theme_v1';

export function isValidZunetTheme(value: unknown): value is ZunetTheme {
  return value === 'vermelho' || value === 'escuro' || value === 'claro';
}

export function readStoredZunetTheme(): ZunetTheme {
  if (typeof window === 'undefined') return 'vermelho';
  try {
    const primary = window.localStorage.getItem(GLOBAL_THEME_STORAGE_KEY);
    if (isValidZunetTheme(primary)) return primary;
    const legacy = window.localStorage.getItem(LEGACY_HEADER_THEME_STORAGE_KEY);
    if (isValidZunetTheme(legacy)) return legacy;
  } catch {
    // Ignore storage access restrictions
  }
  return 'vermelho';
}

export function getThemeChromeColor(theme: ZunetTheme): string {
  if (theme === 'vermelho') return '#B01E23';
  if (theme === 'escuro') return '#09090B';
  return '#FFFFFF';
}

export function applyZunetThemeToDocument(theme: ZunetTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme === 'escuro');
  root.classList.toggle('theme-red', theme === 'vermelho');
  root.classList.toggle('theme-light', theme === 'claro');
  root.style.colorScheme = theme === 'escuro' ? 'dark' : 'light';

  const chromeColor = getThemeChromeColor(theme);
  const barStyle = theme === 'claro' ? 'default' : 'black-translucent';

  root.style.background = '';
  document.body.style.background = '';
  root.style.backgroundColor = chromeColor;
  document.body.style.backgroundColor = chromeColor;

  let themeMeta = document.querySelector('meta[name="theme-color"]');
  if (!themeMeta) {
    themeMeta = document.createElement('meta');
    themeMeta.setAttribute('name', 'theme-color');
    document.head.appendChild(themeMeta);
  }
  themeMeta.setAttribute('content', chromeColor);

  let appleMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (!appleMeta) {
    appleMeta = document.createElement('meta');
    appleMeta.setAttribute('name', 'apple-mobile-web-app-status-bar-style');
    document.head.appendChild(appleMeta);
  }
  appleMeta.setAttribute('content', barStyle);
}

interface ThemeContextValue {
  theme: ZunetTheme;
  setTheme: (next: ZunetTheme) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ZunetTheme>(() => {
    const initial = readStoredZunetTheme();
    applyZunetThemeToDocument(initial);
    return initial;
  });

  useEffect(() => {
    applyZunetThemeToDocument(theme);
  }, [theme]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === GLOBAL_THEME_STORAGE_KEY ||
        event.key === LEGACY_HEADER_THEME_STORAGE_KEY
      ) {
        if (isValidZunetTheme(event.newValue)) {
          setThemeState(event.newValue);
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setTheme = useCallback((next: ZunetTheme) => {
    setThemeState(next);
    applyZunetThemeToDocument(next);
    try {
      window.localStorage.setItem(GLOBAL_THEME_STORAGE_KEY, next);
      window.localStorage.setItem(LEGACY_HEADER_THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage access restrictions
    }
  }, []);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useZunetTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useZunetTheme deve ser usado dentro de ThemeProvider.');
  }
  return ctx;
}
