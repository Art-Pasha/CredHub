import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { LocalStorageProvider, getStorageProvider } from "@/lib/storage";

describe("StorageProvider (LocalStorageProvider)", () => {
  let tempDir: string;
  let provider: LocalStorageProvider;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "credhub-storage-test-"));
    provider = new LocalStorageProvider(tempDir);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("сохраняет файл, проверяет его наличие и читает исходное содержимое без искажений", async () => {
    const content = Buffer.from("Тестовый диплом PDF-содержимое 12345", "utf-8");

    const saved = await provider.save({
      buffer: content,
      originalName: "Диплом бакалавра.pdf",
      mimeType: "application/pdf",
      folder: "files/user-1",
    });

    expect(saved.storageKey).toBeTruthy();
    expect(saved.storageKey).toContain("files/user-1/");
    expect(saved.storageKey.endsWith(".pdf")).toBe(true);
    expect(saved.size).toBe(content.byteLength);

    expect(await provider.exists(saved.storageKey)).toBe(true);

    const readBack = await provider.read(saved.storageKey);
    expect(Buffer.compare(readBack, content)).toBe(0);
  });

  it("физически удаляет файл из локального хранилища", async () => {
    const content = Buffer.from("Сертификат курса", "utf-8");
    const saved = await provider.save({
      buffer: content,
      originalName: "cert.png",
      mimeType: "image/png",
    });

    expect(await provider.exists(saved.storageKey)).toBe(true);

    await provider.delete(saved.storageKey);

    expect(await provider.exists(saved.storageKey)).toBe(false);
    await expect(provider.read(saved.storageKey)).rejects.toThrow();
  });

  it("блокирует попытки выхода за пределы директории хранилища (path traversal)", async () => {
    await expect(provider.read("../package.json")).rejects.toThrow();
    await expect(provider.delete("../../outside.txt")).rejects.toThrow();
    await expect(provider.exists("../secret.db")).rejects.toThrow();
  });

  it("getStorageProvider использует переменную окружения STORAGE_LOCAL_DIR", async () => {
    const prev = process.env.STORAGE_LOCAL_DIR;
    process.env.STORAGE_LOCAL_DIR = tempDir;
    try {
      const envProvider = getStorageProvider();
      const saved = await envProvider.save({
        buffer: Buffer.from("avatar-bytes"),
        originalName: "avatar.jpg",
        mimeType: "image/jpeg",
        folder: "avatars",
      });
      expect(await envProvider.exists(saved.storageKey)).toBe(true);
    } finally {
      if (prev === undefined) {
        delete process.env.STORAGE_LOCAL_DIR;
      } else {
        process.env.STORAGE_LOCAL_DIR = prev;
      }
    }
  });
});
