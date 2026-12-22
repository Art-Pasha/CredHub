"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileType,
  Files,
  Loader2,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { DashboardShell, ShellUserInfo } from "@/components/DashboardShell";
import { FileUploadZone } from "@/components/FileUploadZone";
import { FilePreviewModal } from "@/components/FilePreviewModal";
import { DeleteConfirmModal } from "@/components/DeleteConfirmModal";
import { useI18n } from "@/components/I18nProvider";
import { CategoryFilter, FileCategory } from "@/lib/categories";
import type { CategoryCounts, PublicFile } from "@/lib/files";
import {
  buildFilesApiUrl,
  getCategoryBadgeMeta,
} from "@/lib/dashboard-helpers";
import {
  formatDateLocalized,
  formatFileSizeLocalized,
  translateApiError,
} from "@/lib/i18n";

const INITIAL_COUNTS: CategoryCounts = {
  ALL: 0,
  PDF: 0,
  WORD: 0,
  EXCEL: 0,
  OTHER: 0,
};

function renderFileIcon(category: FileCategory) {
  switch (category) {
    case "PDF":
      return FileText;
    case "WORD":
      return FileType;
    case "EXCEL":
      return FileSpreadsheet;
    case "OTHER":
      return Files;
  }
}

export default function HomePage() {
  const router = useRouter();
  const { locale, t } = useI18n();
  const [user, setUser] = useState<ShellUserInfo | null>(null);
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [files, setFiles] = useState<PublicFile[]>([]);
  const [counts, setCounts] = useState<CategoryCounts>(INITIAL_COUNTS);
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [previewFile, setPreviewFile] = useState<PublicFile | null>(null);
  const [fileToDelete, setFileToDelete] = useState<PublicFile | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Завантаження поточної сесії користувача
  useEffect(() => {
    let active = true;
    async function loadSession() {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (active && data.user) {
            setUser({
              name: data.user.name,
              email: data.user.email,
              avatarUrl: data.user.avatarUrl,
            });
          }
        }
      } catch {
        // Обробиться при наступному запиті
      }
    }
    void loadSession();
    return () => {
      active = false;
    };
  }, [router]);

  // Дебаунс пошукового запиту
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 220);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Завантаження списку файлів із фільтрацією та пошуком
  const fetchFiles = useCallback(async () => {
    setLoadingFiles(true);
    setLoadError(null);
    try {
      const url = buildFilesApiUrl(activeCategory, debouncedSearch);
      const res = await fetch(url, { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoadError(
          translateApiError(data.error, locale, t.dashboard.loadErrorFallback)
        );
        return;
      }
      setFiles((data.files as PublicFile[]) || []);
      if (data.counts) {
        setCounts(data.counts as CategoryCounts);
      }
    } catch {
      setLoadError(t.dashboard.loadNetworkError);
    } finally {
      setLoadingFiles(false);
    }
  }, [
    activeCategory,
    debouncedSearch,
    locale,
    router,
    t.dashboard.loadErrorFallback,
    t.dashboard.loadNetworkError,
  ]);

  useEffect(() => {
    void fetchFiles();
  }, [fetchFiles]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  };

  const handleConfirmDelete = async () => {
    if (!fileToDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/files/${fileToDelete.id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setLoadError(
          translateApiError(data.error, locale, t.dashboard.deleteErrorFallback)
        );
        return;
      }

      if (previewFile?.id === fileToDelete.id) {
        setPreviewFile(null);
      }
      setFileToDelete(null);
      await fetchFiles();
    } catch {
      setLoadError(t.dashboard.deleteNetworkError);
    } finally {
      setDeleting(false);
    }
  };

  const currentCategoryInfo = t.categories[activeCategory] ?? t.categories.ALL;

  return (
    <DashboardShell
      activeCategory={activeCategory}
      onSelectCategory={setActiveCategory}
      user={user}
      onLogout={handleLogout}
      categoryCounts={counts}
    >
      <div className="space-y-6">
        {/* Заголовок розділу та пошук */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              {t.dashboard.activeFilterPrefix}: {currentCategoryInfo.label} (
              {counts[activeCategory] ?? 0})
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              {t.dashboard.title}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {currentCategoryInfo.description}
            </p>
          </div>

          <div className="relative w-full sm:w-80">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t.dashboard.searchPlaceholder}
              aria-label={t.dashboard.searchAria}
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label={t.dashboard.clearSearchAria}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Область завантаження */}
        <FileUploadZone onUploadComplete={() => void fetchFiles()} />

        {/* Помилка завантаження списку */}
        {loadError && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{loadError}</span>
          </div>
        )}

        {/* Список файлів */}
        <section aria-label={t.dashboard.filesListAria}>
          {loadingFiles ? (
            <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 dark:border-slate-800 dark:bg-slate-900">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : files.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <FileCheck2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-3 text-base font-semibold">
                {debouncedSearch.trim()
                  ? `${t.dashboard.emptySearchTitlePrefix}${debouncedSearch.trim()}${t.dashboard.emptySearchTitleSuffix}`
                  : `${t.dashboard.emptyCategoryPrefix}${currentCategoryInfo.label}${t.dashboard.emptyCategorySuffix}`}
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {debouncedSearch.trim()
                  ? t.dashboard.emptySearchHint
                  : t.dashboard.emptyCategoryHint}
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:gap-4">
              {files.map((file) => {
                const Icon = renderFileIcon(file.category);
                const meta = getCategoryBadgeMeta(file.category);
                const localizedCategoryLabel =
                  t.categories[file.category]?.label ?? meta.label;

                return (
                  <article
                    key={file.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-indigo-300 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewFile(file)}
                      className="flex min-w-0 flex-1 items-start gap-3.5 text-left focus:outline-none sm:items-center"
                    >
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${meta.iconBgClass}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-slate-900 hover:text-indigo-600 sm:text-base dark:text-white dark:hover:text-indigo-400">
                            {file.originalName}
                          </h3>
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${meta.badgeClass}`}
                          >
                            {localizedCategoryLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {formatFileSizeLocalized(file.size, locale)} ·{" "}
                          {t.dashboard.uploadedPrefix}{" "}
                          {formatDateLocalized(file.createdAt, locale)}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-100 pt-3 sm:border-t-0 sm:pt-0 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 sm:flex-initial dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.dashboard.previewButton}</span>
                      </button>

                      <a
                        href={`/api/files/${file.id}/download`}
                        download={file.originalName}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 sm:flex-initial"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.dashboard.downloadButton}</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => setFileToDelete(file)}
                        aria-label={`${t.dashboard.deleteButtonAriaPrefix} ${file.originalName}`}
                        title={t.dashboard.deleteTitle}
                        className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Модальне вікно попереднього перегляду */}
      <FilePreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />

      {/* Підтвердження видалення */}
      <DeleteConfirmModal
        file={fileToDelete}
        deleting={deleting}
        onCancel={() => setFileToDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </DashboardShell>
  );
}
