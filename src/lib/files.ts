import path from "node:path";
import type { FileRecord } from "@prisma/client";
import type { CategoryFilter, FileCategory } from "@/lib/categories";

export interface PublicFile {
  id: string;
  originalName: string;
  category: FileCategory;
  mimeType: string;
  size: number;
  description: string | null;
  tags: string[];
  isFavorite: boolean;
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
  return {
    id: record.id,
    originalName: record.originalName,
    category: normalizeCategoryFilter(record.category) as FileCategory,
    mimeType: record.mimeType,
    size: record.size,
    description: record.description ?? null,
    tags: parseTags(record.tags),
    isFavorite: Boolean(record.isFavorite),
    createdAt: record.createdAt.toISOString(),
  };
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
