import type { CategoryFilter, FileCategory } from "@/lib/categories";
import type { FileSortOption } from "@/lib/files";

export const CLIENT_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 МБ по SPEC.md

export function validateUploadFile(file: {
  name: string;
  size: number;
}): string | null {
  if (file.size <= 0) {
    return `Файл «${file.name}» пустой и не может быть загружен.`;
  }
  if (file.size > CLIENT_MAX_FILE_SIZE_BYTES) {
    return `Файл «${file.name}» превышает допустимый лимит 5 МБ.`;
  }
  return null;
}

export interface FilesApiQueryOptions {
  favoritesOnly?: boolean;
  trashOnly?: boolean;
  tag?: string | null;
  sort?: FileSortOption;
  expiry?: "expiring" | "expired" | null;
}

export function buildFilesApiUrl(
  category: CategoryFilter,
  searchQuery: string,
  options?: FilesApiQueryOptions
): string {
  const params = new URLSearchParams();
  if (options?.trashOnly) {
    params.set("trash", "1");
    const trimmed = searchQuery.trim();
    if (trimmed.length > 0) {
      params.set("q", trimmed);
    }
    return `/api/files?${params.toString()}`;
  }
  if (category !== "ALL") {
    params.set("category", category);
  }
  const trimmed = searchQuery.trim();
  if (trimmed.length > 0) {
    params.set("q", trimmed);
  }
  if (options?.favoritesOnly) {
    params.set("favorites", "1");
  }
  const trimmedTag = options?.tag?.trim() ?? "";
  if (trimmedTag.length > 0) {
    params.set("tag", trimmedTag);
  }
  if (options?.expiry) {
    params.set("expiry", options.expiry);
  }
  if (options?.sort && options.sort !== "newest") {
    params.set("sort", options.sort);
  }
  const query = params.toString();
  return query ? `/api/files?${query}` : "/api/files";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

export function formatUploadDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function getCategoryBadgeMeta(category: FileCategory): {
  label: string;
  badgeClass: string;
  iconBgClass: string;
} {
  switch (category) {
    case "PDF":
      return {
        label: "PDF",
        badgeClass:
          "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-900/60",
        iconBgClass:
          "bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400",
      };
    case "WORD":
      return {
        label: "Word",
        badgeClass:
          "bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-900/60",
        iconBgClass:
          "bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400",
      };
    case "EXCEL":
      return {
        label: "Excel",
        badgeClass:
          "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/60",
        iconBgClass:
          "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400",
      };
    case "OTHER":
      return {
        label: "Другие",
        badgeClass:
          "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900/60",
        iconBgClass:
          "bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400",
      };
  }
}
