export type ThemeMode = "light" | "dark";

export const THEME_STORAGE_KEY = "credhub-theme";

export interface SimpleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function isValidThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark";
}

export function resolveInitialTheme(
  storedValue: string | null | undefined,
  prefersDark = false
): ThemeMode {
  if (isValidThemeMode(storedValue)) {
    return storedValue;
  }
  return prefersDark ? "dark" : "light";
}

export function toggleThemeMode(current: ThemeMode): ThemeMode {
  return current === "light" ? "dark" : "light";
}

export function readThemePreference(
  storage: Pick<SimpleStorage, "getItem">
): ThemeMode | null {
  try {
    const raw = storage.getItem(THEME_STORAGE_KEY);
    return isValidThemeMode(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveThemePreference(
  storage: Pick<SimpleStorage, "setItem">,
  theme: ThemeMode
): void {
  try {
    storage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Игнорируем ошибки доступа к localStorage (например, приватный режим)
  }
}

export const THEME_INIT_SCRIPT = `
(function() {
  try {
    var stored = localStorage.getItem('${THEME_STORAGE_KEY}');
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var theme = (stored === 'dark' || stored === 'light') ? stored : (prefersDark ? 'dark' : 'light');
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`.trim();
