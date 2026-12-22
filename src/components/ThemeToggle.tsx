"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { useI18n } from "@/components/I18nProvider";

export function ThemeToggle() {
  const { theme, mounted, toggleTheme } = useTheme();
  const { t } = useI18n();
  const isDark = mounted && theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? t.theme.toLightAria : t.theme.toDarkAria}
      title={isDark ? t.theme.light : t.theme.dark}
      className="inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:px-3 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
    >
      {isDark ? (
        <>
          <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <span className="hidden sm:inline">{t.theme.light}</span>
        </>
      ) : (
        <>
          <Moon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <span className="hidden sm:inline">{t.theme.dark}</span>
        </>
      )}
    </button>
  );
}
