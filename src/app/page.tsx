"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  ArrowUpDown,
  Clock,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileType,
  Files,
  LayoutGrid,
  List,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
  Share2,
  Star,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { DashboardShell, ShellUserInfo } from "@/components/DashboardShell";
import { FileUploadZone } from "@/components/FileUploadZone";
import { FilePreviewModal } from "@/components/FilePreviewModal";
import { DeleteConfirmModal } from "@/components/DeleteConfirmModal";
import { EditFileModal } from "@/components/EditFileModal";
import { ShareFileModal } from "@/components/ShareFileModal";
import { useI18n } from "@/components/I18nProvider";
import { CategoryFilter, FileCategory } from "@/lib/categories";
import type { CategoryCounts, FileSortOption, PublicFile } from "@/lib/files";
import {
  buildFilesApiUrl,
  getCategoryBadgeMeta,
} from "@/lib/dashboard-helpers";
import {
  formatDateLocalized,
  formatFileSizeLocalized,
  formatShortDateLocalized,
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
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [trashOnly, setTrashOnly] = useState(false);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [sortOption, setSortOption] = useState<FileSortOption>("newest");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("credhub-view-mode");
      if (saved === "grid" || saved === "list") {
        setViewMode(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  const handleChangeViewMode = (mode: "list" | "grid") => {
    setViewMode(mode);
    try {
      window.localStorage.setItem("credhub-view-mode", mode);
    } catch {
      // ignore
    }
  };

  const [files, setFiles] = useState<PublicFile[]>([]);
  const [counts, setCounts] = useState<CategoryCounts>(INITIAL_COUNTS);
  const [favoritesCount, setFavoritesCount] = useState(0);
  const [expiringCount, setExpiringCount] = useState(0);
  const [trashCount, setTrashCount] = useState(0);
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  const [emptyingTrash, setEmptyingTrash] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [previewFile, setPreviewFile] = useState<PublicFile | null>(null);
  const [editingFile, setEditingFile] = useState<PublicFile | null>(null);
  const [sharingFile, setSharingFile] = useState<PublicFile | null>(null);
  const [fileToDelete, setFileToDelete] = useState<PublicFile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);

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

  // Завантаження списку файлів із фільтрацією, обраним, тегом та пошуком
  const fetchFiles = useCallback(async () => {
    setLoadingFiles(true);
    setLoadError(null);
    try {
      const url = buildFilesApiUrl(activeCategory, debouncedSearch, {
        favoritesOnly,
        trashOnly,
        tag: activeTag,
        expiry: expiringOnly ? "expiring" : null,
        sort: sortOption,
      });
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
      if (typeof data.favoritesCount === "number") {
        setFavoritesCount(data.favoritesCount);
      }
      if (typeof data.expiringCount === "number") {
        setExpiringCount(data.expiringCount);
      }
      if (typeof data.trashCount === "number") {
        setTrashCount(data.trashCount);
      }
      if (Array.isArray(data.availableTags)) {
        setAvailableTags(data.availableTags as string[]);
      }
    } catch {
      setLoadError(t.dashboard.loadNetworkError);
    } finally {
      setLoadingFiles(false);
    }
  }, [
    activeCategory,
    activeTag,
    debouncedSearch,
    expiringOnly,
    favoritesOnly,
    locale,
    router,
    sortOption,
    t.dashboard.loadErrorFallback,
    t.dashboard.loadNetworkError,
    trashOnly,
  ]);

  useEffect(() => {
    setSelectedIds([]);
    void fetchFiles();
  }, [fetchFiles]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  };

  const handleToggleFavorite = async (file: PublicFile) => {
    try {
      const res = await fetch(`/api/files/${file.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isFavorite: !file.isFavorite }),
      });
      if (res.ok) {
        await fetchFiles();
      }
    } catch {
      setLoadError(t.metadata.saveNetworkError);
    }
  };

  const handleConfirmDelete = async () => {
    if (!fileToDelete) return;
    setDeleting(true);
    try {
      const endpoint = trashOnly
        ? `/api/files/${fileToDelete.id}`
        : `/api/files/${fileToDelete.id}?soft=1`;
      const res = await fetch(endpoint, {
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

  const handleRestoreFile = async (file: PublicFile) => {
    try {
      const res = await fetch(`/api/files/${file.id}/restore`, {
        method: "POST",
      });
      if (res.ok) {
        await fetchFiles();
      }
    } catch {
      setLoadError(t.dashboard.loadNetworkError);
    }
  };

  const toggleSelectFile = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === files.length && files.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(files.map((f) => f.id));
    }
  };

  const handleBatchZip = async () => {
    if (selectedIds.length === 0) return;
    setBatchBusy(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/files/batch-zip", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ids: selectedIds }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setLoadError(
          translateApiError(data.error, locale, t.batch.zipError)
        );
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "credhub-documents.zip";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setLoadError(t.batch.zipError);
    } finally {
      setBatchBusy(false);
    }
  };

  const handleBatchTrash = async () => {
    if (selectedIds.length === 0) return;
    setBatchBusy(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/files/batch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "trash", ids: selectedIds }),
      });
      if (res.ok) {
        setSelectedIds([]);
        await fetchFiles();
      }
    } catch {
      setLoadError(t.dashboard.deleteNetworkError);
    } finally {
      setBatchBusy(false);
    }
  };

  const handleEmptyTrash = async () => {
    if (!window.confirm(t.trash.emptyTrashConfirm)) return;
    setEmptyingTrash(true);
    try {
      const res = await fetch("/api/files/trash", { method: "DELETE" });
      if (res.ok) {
        await fetchFiles();
      }
    } catch {
      setLoadError(t.dashboard.deleteNetworkError);
    } finally {
      setEmptyingTrash(false);
    }
  };

  const currentCategoryInfo = t.categories[activeCategory] ?? t.categories.ALL;

  const renderExpiryBadge = (file: PublicFile) => {
    if (!file.expiresAt || file.expirationStatus === "none") return null;
    const formattedDate = formatShortDateLocalized(file.expiresAt, locale);

    if (file.expirationStatus === "expired") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-inset ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-900/60">
          <Clock className="h-3 w-3" aria-hidden="true" />
          <span>
            {t.expiry.expiredBadge} ({formattedDate})
          </span>
        </span>
      );
    }

    if (file.expirationStatus === "expiring_soon") {
      const days = file.daysUntilExpiry ?? 0;
      const label =
        days === 0
          ? t.expiry.expiresToday
          : `${t.expiry.expiresInPrefix} ${days} ${t.expiry.daysSuffix}`;
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900/60">
          <Clock className="h-3 w-3" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-900/60">
        <Clock className="h-3 w-3" aria-hidden="true" />
        <span>
          {t.expiry.validUntilPrefix} {formattedDate}
        </span>
      </span>
    );
  };

  const sidebarExtra = (
    <div className="space-y-4 border-t border-slate-200 pt-4 dark:border-slate-800">
      <div className="space-y-1">
        {/* Фільтр «Обране» */}
        <button
          type="button"
          onClick={() => {
            setTrashOnly(false);
            setFavoritesOnly((prev) => !prev);
          }}
          aria-pressed={!trashOnly && favoritesOnly}
          className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors ${
            !trashOnly && favoritesOnly
              ? "bg-amber-500 text-white shadow-sm"
              : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/80"
          }`}
        >
          <span className="flex items-center gap-3 truncate">
            <Star
              className={`h-4 w-4 shrink-0 ${
                !trashOnly && favoritesOnly
                  ? "fill-white text-white"
                  : "text-amber-500 dark:text-amber-400"
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{t.metadata.favoritesFilter}</span>
          </span>
          <span
            className={`ml-2 inline-flex min-w-[1.5rem] items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold ${
              !trashOnly && favoritesOnly
                ? "bg-white/20 text-white"
                : "bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {favoritesCount}
          </span>
        </button>

        {/* Фільтр «Строк дії» */}
        <button
          type="button"
          onClick={() => {
            setTrashOnly(false);
            setExpiringOnly((prev) => !prev);
          }}
          aria-pressed={!trashOnly && expiringOnly}
          className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors ${
            !trashOnly && expiringOnly
              ? "bg-rose-600 text-white shadow-sm"
              : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/80"
          }`}
        >
          <span className="flex items-center gap-3 truncate">
            <Clock
              className={`h-4 w-4 shrink-0 ${
                !trashOnly && expiringOnly
                  ? "text-white"
                  : "text-rose-500 dark:text-rose-400"
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{t.expiry.sidebarFilter}</span>
          </span>
          <span
            className={`ml-2 inline-flex min-w-[1.5rem] items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold ${
              !trashOnly && expiringOnly
                ? "bg-white/20 text-white"
                : expiringCount > 0
                  ? "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                  : "bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {expiringCount}
          </span>
        </button>

        {/* Розділ «Кошик» */}
        <button
          type="button"
          onClick={() => setTrashOnly((prev) => !prev)}
          aria-pressed={trashOnly}
          className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors ${
            trashOnly
              ? "bg-slate-800 text-white shadow-sm dark:bg-slate-700"
              : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/80"
          }`}
        >
          <span className="flex items-center gap-3 truncate">
            <Trash2
              className={`h-4 w-4 shrink-0 ${
                trashOnly
                  ? "text-white"
                  : "text-slate-500 dark:text-slate-400"
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{t.trash.sidebarLabel}</span>
          </span>
          <span
            className={`ml-2 inline-flex min-w-[1.5rem] items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold ${
              trashOnly
                ? "bg-white/20 text-white"
                : "bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {trashCount}
          </span>
        </button>
      </div>

      {/* Хмара тегів */}
      {availableTags.length > 0 && (
        <div>
          <div className="mb-2 flex items-center justify-between px-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t.metadata.tagsHeading}
            </span>
            {activeTag && (
              <button
                type="button"
                onClick={() => setActiveTag(null)}
                className="text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                {t.metadata.allTagsClear}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 px-2">
            {availableTags.map((tag) => {
              const isSelected =
                activeTag?.toLowerCase() === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    setActiveTag((prev) =>
                      prev?.toLowerCase() === tag.toLowerCase() ? null : tag
                    )
                  }
                  aria-pressed={isSelected}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                    isSelected
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  <Tag className="h-3 w-3" aria-hidden="true" />
                  <span>{tag}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <DashboardShell
      activeCategory={activeCategory}
      onSelectCategory={(cat) => {
        setTrashOnly(false);
        setActiveCategory(cat);
      }}
      user={user}
      onLogout={handleLogout}
      categoryCounts={counts}
      sidebarExtra={sidebarExtra}
    >
      <div className="space-y-6">
        {/* Заголовок розділу та пошук */}
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            {trashOnly ? (
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  {t.trash.title} ({trashCount})
                </h1>
                {trashCount > 0 && (
                  <button
                    type="button"
                    disabled={emptyingTrash}
                    onClick={() => void handleEmptyTrash()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
                  >
                    {emptyingTrash ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{t.trash.emptyTrashButton}</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    {t.dashboard.activeFilterPrefix}: {currentCategoryInfo.label} (
                    {counts[activeCategory] ?? 0})
                  </span>
                  {favoritesOnly && (
                    <button
                      type="button"
                      onClick={() => setFavoritesOnly(false)}
                      className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300"
                    >
                      <Star className="h-3 w-3 fill-current" />
                      <span>{t.metadata.favoritesFilter}</span>
                      <X className="h-3 w-3" />
                    </button>
                  )}
                  {expiringOnly && (
                    <button
                      type="button"
                      onClick={() => setExpiringOnly(false)}
                      className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300"
                    >
                      <Clock className="h-3 w-3" />
                      <span>{t.expiry.sidebarFilter}</span>
                      <X className="h-3 w-3" />
                    </button>
                  )}
                  {activeTag && (
                    <button
                      type="button"
                      onClick={() => setActiveTag(null)}
                      className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <span>
                        {t.metadata.activeTagPrefix}: #{activeTag}
                      </span>
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                  {t.dashboard.title}
                </h1>
              </>
            )}
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {trashOnly ? t.trash.description : currentCategoryInfo.description}
            </p>
          </div>

          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center xl:w-auto">
            <div className="relative min-w-0 flex-1 xl:w-72 xl:flex-initial">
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

            <div className="flex shrink-0 items-center gap-2">
              <div className="relative flex-1 sm:flex-initial">
                <ArrowUpDown
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <select
                  aria-label={t.viewAndStats.sortAria}
                  value={sortOption}
                  onChange={(e) =>
                    setSortOption(e.target.value as FileSortOption)
                  }
                  className="w-full appearance-none whitespace-nowrap rounded-xl border border-slate-200 bg-white py-2.5 pl-8 pr-7 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="newest">{t.viewAndStats.sortNewest}</option>
                  <option value="oldest">{t.viewAndStats.sortOldest}</option>
                  <option value="name_asc">{t.viewAndStats.sortNameAsc}</option>
                  <option value="name_desc">{t.viewAndStats.sortNameDesc}</option>
                  <option value="size_desc">{t.viewAndStats.sortSizeDesc}</option>
                  <option value="size_asc">{t.viewAndStats.sortSizeAsc}</option>
                </select>
              </div>

              <div className="inline-flex shrink-0 items-center rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => handleChangeViewMode("list")}
                  aria-label={t.viewAndStats.viewListAria}
                  aria-pressed={viewMode === "list"}
                  title={t.viewAndStats.viewListAria}
                  className={`rounded-lg p-1.5 transition-colors ${
                    viewMode === "list"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <List className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeViewMode("grid")}
                  aria-label={t.viewAndStats.viewGridAria}
                  aria-pressed={viewMode === "grid"}
                  title={t.viewAndStats.viewGridAria}
                  className={`rounded-lg p-1.5 transition-colors ${
                    viewMode === "grid"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Область завантаження (лише для активних документів) */}
        {!trashOnly && (
          <FileUploadZone onUploadComplete={() => void fetchFiles()} />
        )}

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

        {/* Панель пакетних дій для вибраних документів */}
        {!trashOnly && !loadingFiles && files.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 sm:text-sm dark:text-slate-300">
              <input
                type="checkbox"
                checked={
                  files.length > 0 && selectedIds.length === files.length
                }
                onChange={toggleSelectAll}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                {selectedIds.length > 0
                  ? `${t.batch.selectedPrefix}: ${selectedIds.length}`
                  : t.batch.selectAll}
              </span>
            </label>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => void handleBatchZip()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60"
                >
                  {batchBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {batchBusy ? t.batch.zipping : t.batch.downloadZip}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => void handleBatchTrash()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.batch.moveSelectedToTrash}</span>
                </button>

                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => setSelectedIds([])}
                  className="rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  {t.batch.clearSelection}
                </button>
              </div>
            )}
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
                {trashOnly
                  ? t.trash.emptyTitle
                  : debouncedSearch.trim()
                    ? `${t.dashboard.emptySearchTitlePrefix}${debouncedSearch.trim()}${t.dashboard.emptySearchTitleSuffix}`
                    : `${t.dashboard.emptyCategoryPrefix}${currentCategoryInfo.label}${t.dashboard.emptyCategorySuffix}`}
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {trashOnly
                  ? t.trash.emptyHint
                  : debouncedSearch.trim()
                    ? t.dashboard.emptySearchHint
                    : t.dashboard.emptyCategoryHint}
              </p>
            </div>
          ) : trashOnly ? (
            <div className="grid gap-3 sm:gap-4">
              {files.map((file) => {
                const Icon = renderFileIcon(file.category);
                const meta = getCategoryBadgeMeta(file.category);
                return (
                  <article
                    key={file.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${meta.iconBgClass}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-semibold text-slate-900 sm:text-base dark:text-white">
                          {file.originalName}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {formatFileSizeLocalized(file.size, locale)}
                          {file.deletedAt
                            ? ` · ${t.trash.deletedPrefix} ${formatDateLocalized(file.deletedAt, locale)}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 border-t border-slate-100 pt-3 sm:border-t-0 sm:pt-0 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => void handleRestoreFile(file)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 sm:flex-initial"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.trash.restoreButton}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFileToDelete(file)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 sm:flex-initial dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.trash.deleteForeverButton}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {files.map((file) => {
                const Icon = renderFileIcon(file.category);
                const meta = getCategoryBadgeMeta(file.category);
                const localizedCategoryLabel =
                  t.categories[file.category]?.label ?? meta.label;
                const isImage = file.mimeType.startsWith("image/");

                return (
                  <article
                    key={file.id}
                    className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-xs transition-colors hover:border-indigo-300 dark:bg-slate-900 dark:hover:border-indigo-700 ${
                      file.isFavorite
                        ? "border-amber-300/80 dark:border-amber-700/70"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    {/* Мініатюра або банер категорії */}
                    <div className="relative h-36 w-full bg-slate-100 dark:bg-slate-950">
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        className="flex h-full w-full items-center justify-center overflow-hidden focus:outline-none"
                      >
                        {isImage ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={`/api/files/${file.id}/download?inline=1`}
                            alt={file.originalName}
                            className="h-full w-full object-cover transition-transform hover:scale-105"
                          />
                        ) : (
                          <span
                            className={`flex h-16 w-16 items-center justify-center rounded-2xl ${meta.iconBgClass}`}
                          >
                            <Icon className="h-8 w-8" aria-hidden="true" />
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleFavorite(file)}
                        aria-label={
                          file.isFavorite
                            ? t.metadata.unpinAria
                            : t.metadata.pinAria
                        }
                        className="absolute right-2.5 top-2.5 rounded-xl bg-white/90 p-1.5 text-slate-500 shadow-xs backdrop-blur hover:text-amber-500 dark:bg-slate-900/90"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            file.isFavorite
                              ? "fill-amber-400 text-amber-400"
                              : ""
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(file.id)}
                          onChange={() => toggleSelectFile(file.id)}
                          aria-label={`${t.batch.selectFileAriaPrefix} ${file.originalName}`}
                          className="h-4 w-4 rounded border-slate-300 bg-white text-indigo-600 shadow-xs focus:ring-indigo-500"
                        />
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${meta.badgeClass}`}
                        >
                          {localizedCategoryLabel}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <button
                          type="button"
                          onClick={() => setPreviewFile(file)}
                          className="w-full text-left focus:outline-none"
                        >
                          <h3 className="truncate text-sm font-semibold text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400">
                            {file.originalName}
                          </h3>
                        </button>

                        {file.description && (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                            {file.description}
                          </p>
                        )}

                        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                          {formatFileSizeLocalized(file.size, locale)} ·{" "}
                          {formatDateLocalized(file.createdAt, locale)}
                        </p>

                        {renderExpiryBadge(file) && (
                          <div className="mt-2">{renderExpiryBadge(file)}</div>
                        )}

                        {file.tags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {file.tags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => setActiveTag(tag)}
                                className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-indigo-100 hover:text-indigo-700 dark:bg-slate-800 dark:text-slate-300"
                              >
                                #{tag}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => setPreviewFile(file)}
                          className="inline-flex h-9 min-w-[100px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                          <span>{t.dashboard.previewButton}</span>
                        </button>

                        <a
                          href={`/api/files/${file.id}/download`}
                          download={file.originalName}
                          title={t.dashboard.downloadButton}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-700"
                        >
                          <Download className="h-4 w-4" aria-hidden="true" />
                        </a>

                        <button
                          type="button"
                          onClick={() => setSharingFile(file)}
                          title={t.share.buttonTitle}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                        >
                          <Share2 className="h-4 w-4" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setEditingFile(file)}
                          title={t.metadata.editButtonTitle}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setFileToDelete(file)}
                          title={t.dashboard.deleteTitle}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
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
                    className={`flex flex-col justify-between gap-4 rounded-2xl border bg-white p-4 shadow-xs transition-colors hover:border-indigo-300 lg:flex-row lg:items-center dark:bg-slate-900 dark:hover:border-indigo-700 ${
                      file.isFavorite
                        ? "border-amber-300/80 dark:border-amber-700/70"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(file.id)}
                        onChange={() => toggleSelectFile(file.id)}
                        aria-label={`${t.batch.selectFileAriaPrefix} ${file.originalName}`}
                        className="mt-2 h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => void handleToggleFavorite(file)}
                        aria-label={
                          file.isFavorite
                            ? t.metadata.unpinAria
                            : t.metadata.pinAria
                        }
                        title={
                          file.isFavorite
                            ? t.metadata.unpinAria
                            : t.metadata.pinAria
                        }
                        className="mt-1 rounded-lg p-1 text-slate-400 transition-colors hover:bg-amber-50 hover:text-amber-500 dark:hover:bg-amber-950/40"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            file.isFavorite
                              ? "fill-amber-400 text-amber-400"
                              : ""
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => setPreviewFile(file)}
                          className="flex w-full items-start gap-3 text-left focus:outline-none sm:items-center"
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
                              {renderExpiryBadge(file)}
                            </div>

                            {file.description && (
                              <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                                {file.description}
                              </p>
                            )}

                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {formatFileSizeLocalized(file.size, locale)} ·{" "}
                              {t.dashboard.uploadedPrefix}{" "}
                              {formatDateLocalized(file.createdAt, locale)}
                            </p>
                          </div>
                        </button>

                        {file.tags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5 pl-14">
                            {file.tags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => setActiveTag(tag)}
                                className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-indigo-100 hover:text-indigo-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-indigo-950/70 dark:hover:text-indigo-300"
                              >
                                #{tag}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-100 pt-3 lg:border-t-0 lg:pt-0 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 lg:flex-initial dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.dashboard.previewButton}</span>
                      </button>

                      <a
                        href={`/api/files/${file.id}/download`}
                        download={file.originalName}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 lg:flex-initial"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.dashboard.downloadButton}</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => setSharingFile(file)}
                        aria-label={`${t.share.buttonTitle} ${file.originalName}`}
                        title={t.share.buttonTitle}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-indigo-900/60 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-400"
                      >
                        <Share2 className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingFile(file)}
                        aria-label={`${t.metadata.editButtonAriaPrefix} ${file.originalName}`}
                        title={t.metadata.editButtonTitle}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-indigo-900/60 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-400"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setFileToDelete(file)}
                        aria-label={`${t.dashboard.deleteButtonAriaPrefix} ${file.originalName}`}
                        title={t.dashboard.deleteTitle}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-400"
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

      {/* Модальне вікно редагування метаданих */}
      <EditFileModal
        file={editingFile}
        onClose={() => setEditingFile(null)}
        onSaved={() => void fetchFiles()}
      />

      {/* Модальне вікно тимчасових посилань */}
      <ShareFileModal
        file={sharingFile}
        onClose={() => setSharingFile(null)}
      />

      {/* Підтвердження видалення */}
      <DeleteConfirmModal
        file={fileToDelete}
        mode={trashOnly ? "permanent" : "trash"}
        deleting={deleting}
        onCancel={() => setFileToDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </DashboardShell>
  );
}
