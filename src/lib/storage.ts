import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 МБ по SPEC.md

export interface SaveFileInput {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  folder?: string;
}

export interface SaveFileResult {
  storageKey: string;
  size: number;
}

export interface StorageProvider {
  save(input: SaveFileInput): Promise<SaveFileResult>;
  read(storageKey: string): Promise<Buffer>;
  delete(storageKey: string): Promise<void>;
  exists(storageKey: string): Promise<boolean>;
}

export class LocalStorageProvider implements StorageProvider {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
  }

  private resolveSafePath(storageKey: string): string {
    if (!storageKey || storageKey.includes("\0")) {
      throw new Error("Некорректный ключ хранилища");
    }

    const normalizedKey = storageKey.replace(/\\/g, "/");
    const segments = normalizedKey.split("/");
    if (
      normalizedKey.startsWith("/") ||
      segments.some((segment) => segment === "" || segment === "." || segment === "..")
    ) {
      throw new Error("Недопустимый ключ хранилища (path traversal)");
    }

    const resolved = path.resolve(this.baseDir, ...segments);
    const prefix = this.baseDir.endsWith(path.sep)
      ? this.baseDir
      : this.baseDir + path.sep;

    if (!resolved.startsWith(prefix)) {
      throw new Error("Недопустимый ключ хранилища (выход за пределы директории)");
    }

    return resolved;
  }

  async save(input: SaveFileInput): Promise<SaveFileResult> {
    const rawExt = path.extname(input.originalName || "").toLowerCase();
    const safeExt = /^\.[a-z0-9]{1,10}$/.test(rawExt) ? rawExt : "";
    const fileName = `${crypto.randomUUID()}${safeExt}`;

    let storageKey = fileName;
    if (input.folder) {
      const folderSegments = input.folder
        .replace(/\\/g, "/")
        .split("/")
        .filter(Boolean);

      if (
        folderSegments.some(
          (seg) => seg === "." || seg === ".." || !/^[a-zA-Z0-9_-]+$/.test(seg)
        )
      ) {
        throw new Error("Недопустимое имя папки в хранилище");
      }

      if (folderSegments.length > 0) {
        storageKey = `${folderSegments.join("/")}/${fileName}`;
      }
    }

    const targetPath = this.resolveSafePath(storageKey);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, input.buffer);

    return {
      storageKey,
      size: input.buffer.byteLength,
    };
  }

  async read(storageKey: string): Promise<Buffer> {
    const targetPath = this.resolveSafePath(storageKey);
    return await fs.readFile(targetPath);
  }

  async delete(storageKey: string): Promise<void> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      await fs.unlink(targetPath);
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
  }

  async exists(storageKey: string): Promise<boolean> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      const stat = await fs.stat(targetPath);
      return stat.isFile();
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return false;
      }
      throw error;
    }
  }
}

export function getStorageProvider(): StorageProvider {
  const localDir = process.env.STORAGE_LOCAL_DIR || "./storage";
  return new LocalStorageProvider(localDir);
}
