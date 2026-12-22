import { describe, expect, it } from "vitest";
import {
  THEME_STORAGE_KEY,
  readThemePreference,
  resolveInitialTheme,
  saveThemePreference,
  toggleThemeMode,
} from "@/lib/theme";
import { SIDEBAR_CATEGORIES } from "@/lib/categories";

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe("T2 — Светлая/тёмная тема и категории боковой панели (SPEC F4, F7)", () => {
  it("содержит все 5 обязательных категорий фильтрации из SPEC.md F4 в нужном порядке", () => {
    const labels = SIDEBAR_CATEGORIES.map((c) => c.label);
    const ids = SIDEBAR_CATEGORIES.map((c) => c.id);

    expect(labels).toEqual(["Все", "PDF", "Word", "Excel", "Другие"]);
    expect(ids).toEqual(["ALL", "PDF", "WORD", "EXCEL", "OTHER"]);
  });

  it("переключает светлую и тёмную темы туда и обратно", () => {
    expect(toggleThemeMode("light")).toBe("dark");
    expect(toggleThemeMode("dark")).toBe("light");
  });

  it("сохраняет выбранную тему пользователя в хранилище и восстанавливает её между посещениями", () => {
    const storage = createMemoryStorage();

    expect(readThemePreference(storage)).toBeNull();

    saveThemePreference(storage, "dark");
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(readThemePreference(storage)).toBe("dark");

    saveThemePreference(storage, "light");
    expect(readThemePreference(storage)).toBe("light");
  });

  it("корректно определяет начальную тему с учётом сохранённого выбора и системных настроек", () => {
    expect(resolveInitialTheme("dark", false)).toBe("dark");
    expect(resolveInitialTheme("light", true)).toBe("light");
    expect(resolveInitialTheme(null, true)).toBe("dark");
    expect(resolveInitialTheme(null, false)).toBe("light");
    expect(resolveInitialTheme("invalid-value", false)).toBe("light");
  });
});
