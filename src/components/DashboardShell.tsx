"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileSpreadsheet,
  FileText,
  FileType,
  Files,
  FolderOpen,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { CategoryFilter, SIDEBAR_CATEGORIES } from "@/lib/categories";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useI18n } from "@/components/I18nProvider";

export interface ShellUserInfo {
  name: string;
  email: string;
  avatarUrl?: string | null;
}

export interface DashboardShellProps {
  activeCategory?: CategoryFilter;
  onSelectCategory?: (category: CategoryFilter) => void;
  categoryCounts?: Partial<Record<CategoryFilter, number>>;
  user?: ShellUserInfo | null;
  onLogout?: () => void;
  headerActions?: React.ReactNode;
  defaultSidebarCollapsed?: boolean;
  sidebarExtra?: React.ReactNode;
  children: React.ReactNode;
}

function getCategoryIcon(category: CategoryFilter) {
  switch (category) {
    case "ALL":
      return FolderOpen;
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

export function DashboardShell({
  activeCategory = "ALL",
  onSelectCategory,
  categoryCounts,
  user,
  onLogout,
  headerActions,
  defaultSidebarCollapsed = false,
  sidebarExtra,
  children,
}: DashboardShellProps) {
  const { t } = useI18n();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(
    !defaultSidebarCollapsed
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    if (mobileMenuOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const handleCategoryClick = (category: CategoryFilter) => {
    onSelectCategory?.(category);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col p-4">
      <div>
        <div className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {t.shell.categoriesHeading}
        </div>
        <nav aria-label={t.shell.categoriesNavAria} className="space-y-1">
          {SIDEBAR_CATEGORIES.map((item) => {
            const Icon = getCategoryIcon(item.id);
            const isActive = activeCategory === item.id;
            const count = categoryCounts?.[item.id];
            const localizedLabel = t.categories[item.id].label;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleCategoryClick(item.id)}
                aria-pressed={isActive}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-indigo-600 text-white shadow-sm dark:bg-indigo-500"
                    : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/80"
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive
                        ? "text-white"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{localizedLabel}</span>
                </span>

                {typeof count === "number" && (
                  <span
                    className={`ml-2 inline-flex min-w-[1.5rem] items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {sidebarExtra && <div className="mt-5">{sidebarExtra}</div>}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Верхня шапка на всю ширину екрана */}
      <header className="sticky top-0 z-30 w-full border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex h-16 w-full items-center justify-between gap-2 px-3 sm:px-5">
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {/* Мобільна та планшетна (< 1024px) кнопка меню */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t.shell.openMobileMenuAria}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 lg:hidden dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            {/* Десктопна (≥ 1024px) кнопка згортання/розгортання лівої панелі */}
            <button
              type="button"
              onClick={() => setDesktopSidebarOpen((prev) => !prev)}
              aria-label={
                desktopSidebarOpen
                  ? t.shell.collapseSidebarAria
                  : t.shell.expandSidebarAria
              }
              aria-expanded={desktopSidebarOpen}
              title={
                desktopSidebarOpen
                  ? t.shell.collapseSidebarAria
                  : t.shell.expandSidebarAria
              }
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 lg:inline-flex dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {desktopSidebarOpen ? (
                <PanelLeftClose className="h-5 w-5" aria-hidden="true" />
              ) : (
                <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
              )}
            </button>

            <Link
              href="/"
              className="flex shrink-0 items-center gap-2 font-bold tracking-tight text-slate-900 dark:text-white"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="hidden text-lg min-[400px]:inline">CredHub</span>
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {headerActions}
            <LanguageSwitcher />
            <ThemeToggle />

            {user ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <Link
                  href="/profile"
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 sm:px-3 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {user.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.avatarUrl}
                      alt={user.name}
                      className="h-6 w-6 rounded-full object-cover"
                    />
                  ) : (
                    <User className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  )}
                  <span className="hidden max-w-[120px] truncate sm:inline">
                    {user.name}
                  </span>
                </Link>

                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    aria-label={t.shell.logoutAria}
                    title={t.shell.logout}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition-colors hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : (
              <Link
                href="/profile"
                className="inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 sm:px-3 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <User className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span className="hidden sm:inline">{t.shell.profile}</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Висувне меню для мобільних і планшетів (< 1024px) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t.shell.categoriesNavAria}
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
              <span className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <ShieldCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <span>CredHub</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label={t.shell.closeMobileMenuAria}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{renderSidebarContent()}</div>
          </aside>
        </div>
      )}

      {/* Основна сітка: ліва панель притиснута до лівого краю екрана на десктопі (≥ 1024px) */}
      <div className="flex w-full flex-1">
        {desktopSidebarOpen && (
          <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
            <div className="sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
              {renderSidebarContent()}
            </div>
          </aside>
        )}

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
