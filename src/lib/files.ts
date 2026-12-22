import path from "node:path";
import type { FileRecord } from "@prisma/client";
import type { CategoryFilter, FileCategory } from "@/lib/categories";

export type ExpirationStatus = "none" | "valid" | "expiring_soon" | "expired";

export const EXPIRING_SOON_DAYS = 30;

export function getExpirationStatus(
  expiresAt: Date | string | null | undefined,
  now: Date = new Date()
): { status: ExpirationStatus; daysLeft: number | null } {
  if (!expiresAt) {
    return { status: "none", daysLeft: null };
  }

  const target =
    typeof expiresAt === "string" ? new Date(expiresAt) : expiresAt;
  if (Number.isNaN(target.getTime())) {
    return { status: "none", daysLeft: null };
  }

  const dayMs = 24 * 60 * 60 * 1000;
  const targetDayUtc = Date.UTC(
    target.getUTCFullYear(),
    target.getUTCMonth(),
    target.getUTCDate()
  );
  const nowDayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  const daysLeft = Math.round((targetDayUtc - nowDayUtc) / dayMs);

  if (daysLeft < 0) {
    return { status: "expired", daysLeft };
  }
  if (daysLeft <= EXPIRING_SOON_DAYS) {
    return { status: "expiring_soon", daysLeft };
  }
  return { status: "valid", daysLeft };
}

export interface PublicFile {
  id: string;
  originalName: string;
  category: FileCategory;
  mimeType: string;
  size: number;
  description: string | null;
  tags: string[];
  isFavorite: boolean;
  expiresAt: string | null;
  expirationStatus: ExpirationStatus;
  daysUntilExpiry: number | null;
  deletedAt: string | null;
  createdAt: string;
}

const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 30;

export function parseTags(
  raw: string | string[] | null | undefined
): string[] {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : raw.split(",");
  const result: string[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    if (typeof item !== "string") continue;
    const cleaned = item
      .trim()
      .replace(/^#+/, "")
      .replace(/\s+/g, " ")
      .slice(0, MAX_TAG_LENGTH)
      .trim();
    if (!cleaned) continue;
    const lower = cleaned.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    result.push(cleaned);
    if (result.length >= MAX_TAGS) break;
  }

  return result;
}

export function serializeTags(tags: string[]): string {
  return parseTags(tags).join(",");
}

export type CategoryCounts = Record<CategoryFilter, number>;

export type FileSortOption =
  | "newest"
  | "oldest"
  | "name_asc"
  | "name_desc"
  | "size_desc"
  | "size_asc";

export function normalizeSortOption(
  value: string | null | undefined
): FileSortOption {
  switch ((value || "").trim().toLowerCase()) {
    case "oldest":
      return "oldest";
    case "name_asc":
      return "name_asc";
    case "name_desc":
      return "name_desc";
    case "size_desc":
      return "size_desc";
    case "size_asc":
      return "size_asc";
    default:
      return "newest";
  }
}

export function buildFileOrderBy(sort: FileSortOption) {
  switch (sort) {
    case "oldest":
      return { createdAt: "asc" as const };
    case "name_asc":
      return { nameLower: "asc" as const };
    case "name_desc":
      return { nameLower: "desc" as const };
    case "size_desc":
      return { size: "desc" as const };
    case "size_asc":
      return { size: "asc" as const };
    default:
      return { createdAt: "desc" as const };
  }
}

const WORD_MIME_TYPES = new Set([
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const EXCEL_MIME_TYPES = new Set([
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

const FALLBACK_MIME_BY_EXT: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

export function detectFileCategory(
  fileName: string,
  mimeType = ""
): FileCategory {
  const ext = path.extname(fileName || "").toLowerCase();
  const normalizedMime = mimeType.split(";")[0].trim().toLowerCase();

  if (ext === ".pdf" || normalizedMime === "application/pdf") {
    return "PDF";
  }

  if (ext === ".doc" || ext === ".docx" || WORD_MIME_TYPES.has(normalizedMime)) {
    return "WORD";
  }

  if (ext === ".xls" || ext === ".xlsx" || EXCEL_MIME_TYPES.has(normalizedMime)) {
    return "EXCEL";
  }

  return "OTHER";
}

export function inferMimeType(fileName: string, providedMime?: string): string {
  const cleanProvided = (providedMime || "").trim();
  if (cleanProvided && cleanProvided !== "application/octet-stream") {
    return cleanProvided;
  }
  const ext = path.extname(fileName || "").toLowerCase();
  return FALLBACK_MIME_BY_EXT[ext] || "application/octet-stream";
}

export function normalizeCategoryFilter(
  value: string | null | undefined
): CategoryFilter {
  const upper = (value || "ALL").trim().toUpperCase();
  if (
    upper === "ALL" ||
    upper === "PDF" ||
    upper === "WORD" ||
    upper === "EXCEL" ||
    upper === "OTHER"
  ) {
    return upper;
  }
  return "ALL";
}

export function toPublicFile(record: FileRecord): PublicFile {
  const expiry = getExpirationStatus(record.expiresAt);
  return {
    id: record.id,
    originalName: record.originalName,
    category: normalizeCategoryFilter(record.category) as FileCategory,
    mimeType: record.mimeType,
    size: record.size,
    description: record.description ?? null,
    tags: parseTags(record.tags),
    isFavorite: Boolean(record.isFavorite),
    expiresAt: record.expiresAt ? record.expiresAt.toISOString() : null,
    expirationStatus: expiry.status,
    daysUntilExpiry: expiry.daysLeft,
    deletedAt: record.deletedAt ? record.deletedAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
  };
}

const SAFE_INLINE_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/avif",
]);

export function isSafeInlineMimeType(mimeType: string | null | undefined): boolean {
  const normalized = (mimeType || "").split(";")[0].trim().toLowerCase();
  return SAFE_INLINE_MIME_TYPES.has(normalized);
}

export function buildContentDisposition(
  fileName: string,
  mode: "attachment" | "inline" = "attachment"
): string {
  const sanitized = (fileName || "document").replace(/[\r\n"]/g, "_");
  const asciiFallback = sanitized.replace(/[^\x20-\x7E]/g, "_") || "document";
  const encoded = encodeURIComponent(sanitized);
  return `${mode}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}
