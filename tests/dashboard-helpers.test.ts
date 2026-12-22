import { describe, expect, it } from "vitest";
import {
  CLIENT_MAX_FILE_SIZE_BYTES,
  buildFilesApiUrl,
  formatFileSize,
  getCategoryBadgeMeta,
  validateUploadFile,
} from "@/lib/dashboard-helpers";

describe("T7 — Клиентская логика дашборда (SPEC F3, F4)", () => {
  it("проверяет лимит 5 МБ и непустой размер файла перед отправкой на сервер", () => {
    expect(CLIENT_MAX_FILE_SIZE_BYTES).toBe(5 * 1024 * 1024);

    expect(
      validateUploadFile({ name: "empty.pdf", size: 0 })
    ).toContain("пустой");

    expect(
      validateUploadFile({
        name: "large.pdf",
        size: CLIENT_MAX_FILE_SIZE_BYTES + 1,
      })
    ).toContain("5 МБ");

    expect(
      validateUploadFile({
        name: "diploma.pdf",
        size: CLIENT_MAX_FILE_SIZE_BYTES,
      })
    ).toBeNull();
  });

  it("формирует корректный URL запроса списка файлов с категорией и поисковой строкой", () => {
    expect(buildFilesApiUrl("ALL", "")).toBe("/api/files");
    expect(buildFilesApiUrl("PDF", "   ")).toBe("/api/files?category=PDF");
    expect(buildFilesApiUrl("ALL", "Диплом")).toBe(
      `/api/files?q=${encodeURIComponent("Диплом")}`
    );
    expect(buildFilesApiUrl("WORD", " Сертификат ")).toBe(
      `/api/files?category=WORD&q=${encodeURIComponent("Сертификат")}`
    );
  });

  it("корректно форматирует размер файлов и метаданные бейджей категорий", () => {
    expect(formatFileSize(512)).toBe("512 Б");
    expect(formatFileSize(2048)).toBe("2.0 КБ");
    expect(formatFileSize(5 * 1024 * 1024)).toBe("5.00 МБ");

    expect(getCategoryBadgeMeta("PDF").label).toBe("PDF");
    expect(getCategoryBadgeMeta("WORD").label).toBe("Word");
    expect(getCategoryBadgeMeta("EXCEL").label).toBe("Excel");
    expect(getCategoryBadgeMeta("OTHER").label).toBe("Другие");
  });
});
