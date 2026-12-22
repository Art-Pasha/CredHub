"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  ThemeMode,
  readThemePreference,
  resolveInitialTheme,
  saveThemePreference,
  toggleThemeMode,
} from "@/lib/theme";

interface ThemeContextValue {
  theme: ThemeMode;
  mounted: boolean;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  mounted: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

function applyDomTheme(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", mode === "dark");
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const stored = readThemePreference(window.localStorage);
    const prefersDark =
      window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
    const initial = resolveInitialTheme(stored, prefersDark);
    setThemeState(initial);
    applyDomTheme(initial);
    setMounted(true);
  }, []);

  const setTheme = (next: ThemeMode) => {
    setThemeState(next);
    applyDomTheme(next);
    if (typeof window !== "undefined") {
      saveThemePreference(window.localStorage, next);
    }
  };

  const toggleTheme = () => {
    setTheme(toggleThemeMode(theme));
  };

  return (
    <ThemeContext.Provider value={{ theme, mounted, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
