"use client";

import React, { useEffect } from "react";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import type { PublicFile } from "@/lib/files";
import { useI18n } from "@/components/I18nProvider";

export interface DeleteConfirmModalProps {
  file: PublicFile | null;
  mode?: "trash" | "permanent";
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteConfirmModal({
  file,
  mode = "trash",
  deleting,
  onCancel,
  onConfirm,
}: DeleteConfirmModalProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (!file || deleting) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [file, deleting, onCancel]);

  if (!file) return null;

  const isPermanent = mode === "permanent";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        onClick={() => {
          if (!deleting) onCancel();
        }}
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              isPermanent
                ? "bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400"
                : "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400"
            }`}
          >
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="delete-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-white"
            >
              {isPermanent ? t.deleteModal.title : t.trash.moveToTrashTitle}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              {isPermanent
                ? t.deleteModal.bodyBeforeName
                : t.trash.moveToTrashBodyBefore}
              <span className="break-all font-medium text-slate-900 dark:text-slate-100">
                «{file.originalName}»
              </span>
              {isPermanent
                ? t.deleteModal.bodyAfterName
                : t.trash.moveToTrashBodyAfter}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {t.deleteModal.cancel}
          </button>

          <button
            type="button"
            disabled={deleting}
            onClick={onConfirm}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm disabled:opacity-60 ${
              isPermanent
                ? "bg-red-600 hover:bg-red-700"
                : "bg-amber-600 hover:bg-amber-700"
            }`}
          >
            {deleting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {deleting
                ? t.deleteModal.deleting
                : isPermanent
                  ? t.deleteModal.confirm
                  : t.trash.moveToTrashConfirm}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
