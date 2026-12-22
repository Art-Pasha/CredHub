import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  SUPPORTED_LOCALES,
  formatFileSizeLocalized,
  getTranslations,
  readLocalePreference,
  resolveInitialLocale,
  saveLocalePreference,
  translateApiError,
  validateUploadFileLocalized,
} from "@/lib/i18n";

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe("T10 — Локализация интерфейса (UA по умолчанию, RU и EN)", () => {
  it("использует украинский язык по умолчанию и поддерживает UA, RU, EN", () => {
    expect(DEFAULT_LOCALE).toBe("uk");
    expect(SUPPORTED_LOCALES.map((item) => item.code)).toEqual([
      "uk",
      "ru",
      "en",
    ]);
    expect(resolveInitialLocale(null)).toBe("uk");
    expect(resolveInitialLocale("invalid")).toBe("uk");
    expect(resolveInitialLocale("ru")).toBe("ru");
    expect(resolveInitialLocale("en")).toBe("en");
  });

  it("сохраняет и восстанавливает выбранный язык в хранилище", () => {
    const storage = createMemoryStorage();
    expect(readLocalePreference(storage)).toBeNull();

    saveLocalePreference(storage, "en");
    expect(storage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
    expect(readLocalePreference(storage)).toBe("en");

    saveLocalePreference(storage, "ru");
    expect(readLocalePreference(storage)).toBe("ru");
  });

  it("предоставляет переводы категорий, дашборда и профиля на украинском, русском и английском", () => {
    const uk = getTranslations("uk");
    const ru = getTranslations("ru");
    const en = getTranslations("en");

    expect(uk.categories.ALL.label).toBe("Усі");
    expect(uk.categories.OTHER.label).toBe("Інші");
    expect(uk.dashboard.title).toBe("Мої документи");

    expect(ru.categories.ALL.label).toBe("Все");
    expect(ru.categories.OTHER.label).toBe("Другие");
    expect(ru.dashboard.title).toBe("Мои документы");

    expect(en.categories.ALL.label).toBe("All");
    expect(en.categories.OTHER.label).toBe("Other");
    expect(en.dashboard.title).toBe("My Documents");
  });

  it("корректно форматирует размеры, валидирует лимит 5 МБ и переводит ошибки API на выбранный язык", () => {
    expect(formatFileSizeLocalized(1024 * 1024, "uk")).toBe("1.00 МБ");
    expect(formatFileSizeLocalized(1024 * 1024, "en")).toBe("1.00 MB");

    expect(
      validateUploadFileLocalized({ name: "big.pdf", size: 6 * 1024 * 1024 }, "uk")
    ).toContain("5 МБ");
    expect(
      validateUploadFileLocalized({ name: "big.pdf", size: 6 * 1024 * 1024 }, "en")
    ).toContain("5 MB");

    expect(
      translateApiError("Неверный email или пароль", "uk", "Помилка")
    ).toBe("Невірний email або пароль");
    expect(
      translateApiError("Неверный email или пароль", "en", "Error")
    ).toBe("Invalid email or password");
  });
});
