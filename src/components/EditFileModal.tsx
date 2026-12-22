"use client";

import React, { useEffect, useState } from "react";
import { Calendar, Loader2, Star, Tag, X } from "lucide-react";
import type { PublicFile } from "@/lib/files";
import { useI18n } from "@/components/I18nProvider";
import { translateApiError } from "@/lib/i18n";

export interface EditFileModalProps {
  file: PublicFile | null;
  onClose: () => void;
  onSaved: (updated: PublicFile) => void;
}

export function EditFileModal({ file, onClose, onSaved }: EditFileModalProps) {
  const { locale, t } = useI18n();
  const [originalName, setOriginalName] = useState("");
  const [description, setDescription] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [expiresAtInput, setExpiresAtInput] = useState("");
  const [isFavorite, setIsFavorite] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) return;
    setOriginalName(file.originalName);
    setDescription(file.description ?? "");
    setTagsInput(file.tags.join(", "));
    setExpiresAtInput(file.expiresAt ? file.expiresAt.slice(0, 10) : "");
    setIsFavorite(file.isFavorite);
    setError(null);
  }, [file]);

  useEffect(() => {
    if (!file || saving) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [file, saving, onClose]);

  if (!file) return null;

  const previewTags = tagsInput
    .split(",")
    .map((item) => item.trim().replace(/^#+/, ""))
    .filter(Boolean)
    .slice(0, 10);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const res = await fetch(`/api/files/${file.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          originalName,
          description,
          tags: tagsInput,
          expiresAt: expiresAtInput ? expiresAtInput : null,
          isFavorite,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          translateApiError(data.error, locale, t.metadata.saveErrorFallback)
        );
        return;
      }
      onSaved(data.file as PublicFile);
      onClose();
    } catch {
      setError(t.metadata.saveNetworkError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-file-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        onClick={() => {
          if (!saving) onClose();
        }}
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="edit-file-modal-title"
            className="text-lg font-semibold text-slate-900 dark:text-white"
          >
            {t.metadata.modalTitle}
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={t.preview.closeAria}
            className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="edit-file-name"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              {t.metadata.nameLabel}
            </label>
            <input
              id="edit-file-name"
              type="text"
              required
              maxLength={200}
              value={originalName}
              onChange={(e) => setOriginalName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="edit-file-description"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              {t.metadata.descriptionLabel}
            </label>
            <textarea
              id="edit-file-description"
              rows={3}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.metadata.descriptionPlaceholder}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="edit-file-tags"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              {t.metadata.tagsLabel}
            </label>
            <div className="relative">
              <Tag
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="edit-file-tags"
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder={t.metadata.tagsPlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t.metadata.tagsHint}
            </p>
            {previewTags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {previewTags.map((tag, idx) => (
                  <span
                    key={`${tag}-${idx}`}
                    className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="edit-file-expiry"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {t.expiry.fieldLabel}
              </label>
              {expiresAtInput && (
                <button
                  type="button"
                  onClick={() => setExpiresAtInput("")}
                  className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  {t.expiry.clearDate}
                </button>
              )}
            </div>
            <div className="relative">
              <Calendar
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="edit-file-expiry"
                type="date"
                value={expiresAtInput}
                onChange={(e) => setExpiresAtInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            <input
              type="checkbox"
              checked={isFavorite}
              onChange={(e) => setIsFavorite(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <Star
              className={`h-4 w-4 ${
                isFavorite
                  ? "fill-amber-400 text-amber-400"
                  : "text-slate-400"
              }`}
              aria-hidden="true"
            />
            <span>{t.metadata.favoriteCheckbox}</span>
          </label>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {t.metadata.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{saving ? t.metadata.saving : t.metadata.save}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
