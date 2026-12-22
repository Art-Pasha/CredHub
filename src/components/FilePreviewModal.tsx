"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileQuestion,
  Loader2,
  X,
} from "lucide-react";
import type { PublicFile } from "@/lib/files";
import type { FilePreviewPayload } from "@/lib/preview";
import { useI18n } from "@/components/I18nProvider";
import { formatFileSizeLocalized, translateApiError } from "@/lib/i18n";

export interface FilePreviewModalProps {
  file: PublicFile | null;
  onClose: () => void;
}

export function FilePreviewModal({ file, onClose }: FilePreviewModalProps) {
  const { locale, t } = useI18n();
  const [preview, setPreview] = useState<FilePreviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);

  useEffect(() => {
    if (!file) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [file, onClose]);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      setError(null);
      setActiveSheetIdx(0);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setPreview(null);
    setActiveSheetIdx(0);

    async function loadPreview(fileId: string) {
      try {
        const res = await fetch(`/api/files/${fileId}/preview`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (!cancelled) {
            setError(
              translateApiError(
                data.error,
                locale,
                t.preview.loadErrorFallback
              )
            );
          }
          return;
        }
        if (!cancelled) {
          setPreview(data.preview as FilePreviewPayload);
        }
      } catch {
        if (!cancelled) {
          setError(t.preview.networkError);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadPreview(file.id);
    return () => {
      cancelled = true;
    };
  }, [file, locale, t.preview.loadErrorFallback, t.preview.networkError]);

  if (!file) return null;

  const downloadUrl = `/api/files/${file.id}/download`;
  const categoryLabel = t.categories[file.category]?.label ?? file.category;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Шапка вікна перегляду */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 dark:border-slate-800">
          <div className="min-w-0 flex-1">
            <h2
              id="preview-modal-title"
              className="truncate text-base font-semibold text-slate-900 sm:text-lg dark:text-white"
            >
              {file.originalName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {categoryLabel} · {formatFileSizeLocalized(file.size, locale)}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href={downloadUrl}
              download={file.originalName}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 sm:text-sm"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{t.preview.downloadOriginal}</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              aria-label={t.preview.closeAria}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Область вмісту */}
        <div className="flex-1 overflow-auto bg-slate-50 p-3 sm:p-6 dark:bg-slate-950">
          {loading && (
            <div className="flex h-64 flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
              <span className="text-sm">{t.preview.loading}</span>
            </div>
          )}

          {!loading && error && (
            <div className="mx-auto flex max-w-md flex-col items-center rounded-2xl border border-red-200 bg-white p-6 text-center dark:border-red-900/60 dark:bg-slate-900">
              <AlertCircle className="h-10 w-10 text-red-500" />
              <p className="mt-3 text-sm font-medium text-red-700 dark:text-red-300">
                {error}
              </p>
              <a
                href={downloadUrl}
                download={file.originalName}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Download className="h-4 w-4" />
                <span>{t.preview.downloadOriginal}</span>
              </a>
            </div>
          )}

          {!loading && !error && preview?.kind === "pdf" && (
            <div className="space-y-3">
              <div className="flex justify-end">
                <a
                  href={preview.inlineUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{t.preview.openPdfNewTab}</span>
                </a>
              </div>
              <iframe
                src={preview.inlineUrl}
                title={file.originalName}
                className="h-[70vh] w-full rounded-xl border border-slate-200 bg-white dark:border-slate-800"
              />
            </div>
          )}

          {!loading && !error && preview?.kind === "image" && (
            <div className="flex min-h-[40vh] items-center justify-center rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={preview.inlineUrl}
                alt={file.originalName}
                className="max-h-[72vh] max-w-full rounded-lg object-contain"
              />
            </div>
          )}

          {!loading && !error && preview?.kind === "docx" && (
            <div className="mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-8 dark:border-slate-800 dark:bg-slate-900">
              {preview.html.trim() ? (
                <div
                  className="space-y-3 text-sm leading-relaxed text-slate-800 dark:text-slate-200 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:text-lg [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-6 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:px-2.5 [&_th]:py-1.5 [&_ul]:list-disc [&_ul]:pl-6 dark:[&_td]:border-slate-700 dark:[&_th]:border-slate-700 dark:[&_th]:bg-slate-800"
                  dangerouslySetInnerHTML={{ __html: preview.html }}
                />
              ) : (
                <p className="text-center text-sm text-slate-500">
                  {t.preview.emptyDocx}
                </p>
              )}
            </div>
          )}

          {!loading && !error && preview?.kind === "xlsx" && (
            <div className="space-y-4">
              {preview.sheets.length > 1 && (
                <div
                  className="flex flex-wrap gap-2"
                  role="tablist"
                  aria-label={t.preview.excelTabsAria}
                >
                  {preview.sheets.map((sheet, idx) => (
                    <button
                      key={sheet.name}
                      type="button"
                      role="tab"
                      aria-selected={activeSheetIdx === idx}
                      onClick={() => setActiveSheetIdx(idx)}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                        activeSheetIdx === idx
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                      }`}
                    >
                      {sheet.name}
                    </button>
                  ))}
                </div>
              )}

              {(() => {
                const sheet = preview.sheets[activeSheetIdx];
                if (!sheet || sheet.rows.length === 0) {
                  return (
                    <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                      {t.preview.emptySheet}
                    </div>
                  );
                }

                const maxCols = sheet.rows.reduce(
                  (max, row) => Math.max(max, row.length),
                  0
                );

                return (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <table className="min-w-full border-collapse text-left text-xs sm:text-sm">
                      <tbody>
                        {sheet.rows.map((row, rowIdx) => (
                          <tr
                            key={rowIdx}
                            className={
                              rowIdx === 0
                                ? "bg-slate-100 font-semibold dark:bg-slate-800"
                                : "border-t border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                            }
                          >
                            {Array.from({ length: maxCols }).map((_, colIdx) => (
                              <td
                                key={colIdx}
                                className="whitespace-nowrap border-r border-slate-200 px-3 py-2 text-slate-800 last:border-r-0 dark:border-slate-800 dark:text-slate-200"
                              >
                                {row[colIdx] ?? ""}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          )}

          {!loading && !error && preview?.kind === "text" && (
            <div className="space-y-2">
              {preview.truncated && (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  {t.preview.textTruncatedHint}
                </p>
              )}
              <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-white p-4 font-mono text-xs leading-relaxed text-slate-800 sm:text-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                {preview.text}
              </pre>
            </div>
          )}

          {!loading && !error && preview?.kind === "unsupported" && (
            <div className="mx-auto flex max-w-md flex-col items-center rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <FileQuestion className="h-7 w-7" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-semibold">
                {t.preview.unsupportedTitle}
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                {preview.reason}
              </p>
              <a
                href={downloadUrl}
                download={file.originalName}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>{t.preview.downloadOriginal}</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
