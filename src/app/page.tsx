"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileCheck2, Search, UploadCloud } from "lucide-react";
import { DashboardShell, ShellUserInfo } from "@/components/DashboardShell";
import { CategoryFilter, SIDEBAR_CATEGORIES } from "@/lib/categories";

export default function HomePage() {
  const router = useRouter();
  const [user, setUser] = useState<ShellUserInfo | null>(null);
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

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
        // Оставляем состояние до следующего запроса
      }
    }
    loadSession();
    return () => {
      active = false;
    };
  }, [router]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  };

  const currentCategoryInfo =
    SIDEBAR_CATEGORIES.find((item) => item.id === activeCategory) ??
    SIDEBAR_CATEGORIES[0];

  return (
    <DashboardShell
      activeCategory={activeCategory}
      onSelectCategory={setActiveCategory}
      user={user}
      onLogout={handleLogout}
      categoryCounts={{
        ALL: 0,
        PDF: 0,
        WORD: 0,
        EXCEL: 0,
        OTHER: 0,
      }}
    >
      <div className="space-y-6">
        {/* Заголовок раздела и строка поиска */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              Активный фильтр: {currentCategoryInfo.label}
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Мои документы
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {currentCategoryInfo.description}
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск по названию..."
              aria-label="Поиск файлов по названию"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
        </div>

        {/* Карточка зоны загрузки (каркас до T5/T7) */}
        <section
          aria-label="Область загрузки документов"
          className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-6 text-center transition-colors dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
            <UploadCloud className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-3 text-base font-semibold">
            Загрузка дипломов и сертификатов
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 sm:text-sm dark:text-slate-400">
            Поддерживаются PDF, Word (.doc, .docx), Excel (.xls, .xlsx),
            изображения и текстовые файлы размером до 5 МБ.
          </p>
        </section>

        {/* Пустое состояние списка файлов */}
        <section
          aria-label="Список документов"
          className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <FileCheck2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-base font-semibold">
            В категории «{currentCategoryInfo.label}» пока нет файлов
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {searchQuery.trim()
              ? `По запросу «${searchQuery.trim()}» ничего не найдено.`
              : "После подключения API загрузки файлов здесь появятся ваши документы."}
          </p>
        </section>
      </div>
    </DashboardShell>
  );
}
