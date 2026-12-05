"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { useIsClient } from "@/hooks/useIsClient";
import {
  readLocalStorageItem,
  useLocalStorageItem,
  writeLocalStorageItem,
} from "@/hooks/useLocalStorageItem";
import {
  applyThemeToDocument,
  DEFAULT_THEME,
  resolveStoredTheme,
  THEME_STORAGE_KEY,
  type AppTheme,
} from "@/lib/theme";

type ThemeContextValue = {
  theme: AppTheme;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  ready: boolean;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  // localStorage is the source of truth; ThemeScript already applied it before paint.
  const ready = useIsClient();
  const theme = resolveStoredTheme(useLocalStorageItem(THEME_STORAGE_KEY));

  // First visit: persist the default and make sure the document matches (side effect only).
  // Skipped during hydration, when `theme` is still the server default; otherwise a
  // light-theme user would see a dark flash before the stored value is read.
  useEffect(() => {
    if (!ready) return;
    if (readLocalStorageItem(THEME_STORAGE_KEY) == null) {
      writeLocalStorageItem(THEME_STORAGE_KEY, DEFAULT_THEME);
    }
    applyThemeToDocument(theme);
  }, [ready, theme]);

  const setTheme = useCallback((next: AppTheme) => {
    writeLocalStorageItem(THEME_STORAGE_KEY, next);
    applyThemeToDocument(next);
  }, []);

  const toggleTheme = useCallback(() => {
    const current = resolveStoredTheme(readLocalStorageItem(THEME_STORAGE_KEY));
    setTheme(current === "dark" ? "light" : "dark");
  }, [setTheme]);

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme, ready }),
    [theme, setTheme, toggleTheme, ready]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
