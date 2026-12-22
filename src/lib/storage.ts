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

export interface SignedUploadInput {
  originalName: string;
  folder?: string;
}

export interface SignedUploadResult {
  uploadUrl: string;
  storageKey: string;
  token?: string;
}

export interface StorageProvider {
  save(input: SaveFileInput): Promise<SaveFileResult>;
  read(storageKey: string): Promise<Buffer>;
  delete(storageKey: string): Promise<void>;
  exists(storageKey: string): Promise<boolean>;
  createSignedUploadUrl?(input: SignedUploadInput): Promise<SignedUploadResult>;
}

function buildSafeStorageKey(originalName: string, folder?: string): string {
  const rawExt = path.extname(originalName || "").toLowerCase();
  const safeExt = /^\.[a-z0-9]{1,10}$/.test(rawExt) ? rawExt : "";
  const fileName = `${crypto.randomUUID()}${safeExt}`;

  if (!folder) {
    return fileName;
  }

  const folderSegments = folder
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

  return folderSegments.length > 0
    ? `${folderSegments.join("/")}/${fileName}`
    : fileName;
}

function assertSafeStorageKey(storageKey: string): string[] {
  if (!storageKey || storageKey.includes("\0")) {
    throw new Error("Некорректный ключ хранилища");
  }
  const normalizedKey = storageKey.replace(/\\/g, "/");
  const segments = normalizedKey.split("/");
  if (
    normalizedKey.startsWith("/") ||
    segments.some(
      (segment) => segment === "" || segment === "." || segment === ".."
    )
  ) {
    throw new Error("Недопустимый ключ хранилища (path traversal)");
  }
  return segments;
}

export class LocalStorageProvider implements StorageProvider {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
  }

  private resolveSafePath(storageKey: string): string {
    const segments = assertSafeStorageKey(storageKey);
    const resolved = path.resolve(this.baseDir, ...segments);
    const prefix = this.baseDir.endsWith(path.sep)
      ? this.baseDir
      : this.baseDir + path.sep;

    if (!resolved.startsWith(prefix)) {
      throw new Error(
        "Недопустимый ключ хранилища (выход за пределы директории)"
      );
    }

    return resolved;
  }

  async save(input: SaveFileInput): Promise<SaveFileResult> {
    const storageKey = buildSafeStorageKey(input.originalName, input.folder);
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

export interface SupabaseStorageConfig {
  url: string;
  serviceRoleKey: string;
  bucket: string;
  fetchImpl?: typeof fetch;
}

export class SupabaseStorageProvider implements StorageProvider {
  private readonly baseUrl: string;
  private readonly serviceRoleKey: string;
  private readonly bucket: string;
  private readonly fetchFn: typeof fetch;

  constructor(config: SupabaseStorageConfig) {
    this.baseUrl = config.url.replace(/\/+$/, "");
    this.serviceRoleKey = config.serviceRoleKey;
    this.bucket = config.bucket;
    this.fetchFn = config.fetchImpl ?? fetch;
  }

  private isJwtKey(): boolean {
    return (
      !this.serviceRoleKey.startsWith("sb_") &&
      this.serviceRoleKey.split(".").length === 3
    );
  }

  private authHeaders(extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = {
      apikey: this.serviceRoleKey,
      ...extra,
    };
    if (this.isJwtKey()) {
      headers.Authorization = `Bearer ${this.serviceRoleKey}`;
    }
    return headers;
  }

  private encodeKey(storageKey: string): string {
    const segments = assertSafeStorageKey(storageKey);
    return segments.map((seg) => encodeURIComponent(seg)).join("/");
  }

  private async readErrorDetail(res: Response): Promise<string> {
    try {
      const text = await res.text();
      if (!text) return "";
      try {
        const parsed = JSON.parse(text) as {
          message?: string;
          error?: string;
        };
        return (parsed.message || parsed.error || text).slice(0, 200);
      } catch {
        return text.slice(0, 200);
      }
    } catch {
      return "";
    }
  }

  async save(input: SaveFileInput): Promise<SaveFileResult> {
    const storageKey = buildSafeStorageKey(input.originalName, input.folder);
    const encodedKey = this.encodeKey(storageKey);
    const url = `${this.baseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encodedKey}`;

    const res = await this.fetchFn(url, {
      method: "POST",
      headers: this.authHeaders({
        "Content-Type": input.mimeType || "application/octet-stream",
        "x-upsert": "true",
      }),
      body: new Uint8Array(input.buffer),
    });

    if (!res.ok) {
      const detail = await this.readErrorDetail(res);
      throw new Error(
        `Supabase Storage save error: HTTP ${res.status}${detail ? ` (${detail})` : ""}`
      );
    }

    return {
      storageKey,
      size: input.buffer.byteLength,
    };
  }

  async read(storageKey: string): Promise<Buffer> {
    const encodedKey = this.encodeKey(storageKey);
    const url = `${this.baseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encodedKey}`;

    const res = await this.fetchFn(url, {
      method: "GET",
      headers: this.authHeaders(),
    });

    if (!res.ok) {
      const detail = await this.readErrorDetail(res);
      throw new Error(
        `Supabase Storage read error: HTTP ${res.status}${detail ? ` (${detail})` : ""}`
      );
    }

    return Buffer.from(await res.arrayBuffer());
  }

  async delete(storageKey: string): Promise<void> {
    const normalized = assertSafeStorageKey(storageKey).join("/");
    const url = `${this.baseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}`;

    const res = await this.fetchFn(url, {
      method: "DELETE",
      headers: this.authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ prefixes: [normalized] }),
    });

    if (!res.ok && res.status !== 404) {
      const detail = await this.readErrorDetail(res);
      throw new Error(
        `Supabase Storage delete error: HTTP ${res.status}${detail ? ` (${detail})` : ""}`
      );
    }
  }

  async exists(storageKey: string): Promise<boolean> {
    const encodedKey = this.encodeKey(storageKey);
    const url = `${this.baseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encodedKey}`;

    const res = await this.fetchFn(url, {
      method: "HEAD",
      headers: this.authHeaders(),
    });

    return res.ok;
  }

  async createSignedUploadUrl(
    input: SignedUploadInput
  ): Promise<SignedUploadResult> {
    const storageKey = buildSafeStorageKey(input.originalName, input.folder);
    const encodedKey = this.encodeKey(storageKey);
    const signEndpoint = `${this.baseUrl}/storage/v1/object/upload/sign/${encodeURIComponent(this.bucket)}/${encodedKey}`;

    const res = await this.fetchFn(signEndpoint, {
      method: "POST",
      headers: this.authHeaders({
        "Content-Type": "application/json",
        "x-upsert": "true",
      }),
      body: JSON.stringify({}),
    });

    if (!res.ok) {
      const detail = await this.readErrorDetail(res);
      throw new Error(
        `Supabase Storage signed upload error: HTTP ${res.status}${detail ? ` (${detail})` : ""}`
      );
    }

    const data = (await res.json()) as { url?: string; token?: string };
    if (!data.url) {
      throw new Error("Supabase Storage не вернул подписанный URL загрузки");
    }

    const uploadUrl = data.url.startsWith("http")
      ? data.url
      : `${this.baseUrl}/storage/v1${data.url.startsWith("/") ? "" : "/"}${data.url}`;

    return {
      uploadUrl,
      storageKey,
      token: data.token,
    };
  }
}

export function getStorageProvider(): StorageProvider {
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const forcedLocal = process.env.STORAGE_PROVIDER === "local";

  if (!forcedLocal && supabaseUrl && supabaseServiceKey) {
    return new SupabaseStorageProvider({
      url: supabaseUrl,
      serviceRoleKey: supabaseServiceKey,
      bucket: process.env.SUPABASE_STORAGE_BUCKET?.trim() || "credhub-files",
    });
  }

  const localDir = process.env.STORAGE_LOCAL_DIR || "./storage";
  return new LocalStorageProvider(localDir);
}
