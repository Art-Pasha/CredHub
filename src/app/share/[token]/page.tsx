"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileQuestion,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useI18n } from "@/components/I18nProvider";
import type { PublicFile } from "@/lib/files";
import type { FilePreviewPayload } from "@/lib/preview";
import { formatDateLocalized, formatFileSizeLocalized } from "@/lib/i18n";

interface ShareResponse {
  file: PublicFile;
  preview: FilePreviewPayload;
  share: { expiresAt: string };
}

export default function PublicSharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const { locale, t } = useI18n();
  const [data, setData] = useState<ShareResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadShared() {
      setLoading(true);
      setUnavailable(false);
      try {
        const res = await fetch(`/api/share/${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          if (active) setUnavailable(true);
          return;
        }
        const json = (await res.json()) as ShareResponse;
        if (active) setData(json);
      } catch {
        if (active) setUnavailable(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadShared();
    return () => {
      active = false;
    };
  }, [token]);

  const downloadUrl = `/api/share/${encodeURIComponent(token)}/download`;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-4">
          <Link
            href="/"
            className="flex items-center gap-2 font-bold text-slate-900 dark:text-white"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-lg">CredHub</span>
          </Link>

          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 p-4 sm:p-6">
        {loading ? (
          <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
          </div>
        ) : unavailable || !data ? (
          <div className="mx-auto mt-12 max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <AlertCircle className="mx-auto h-12 w-12 text-rose-500" />
            <h1 className="mt-4 text-lg font-bold">
              {t.share.publicExpiredTitle}
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {t.share.publicExpiredHint}
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              {t.share.publicBackHome}
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  {t.share.publicBadge}
                </span>
                <h1 className="mt-2 break-words text-xl font-bold sm:text-2xl">
                  {data.file.originalName}
                </h1>
                {data.file.description && (
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    {data.file.description}
                  </p>
                )}
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {formatFileSizeLocalized(data.file.size, locale)} ·{" "}
                  {t.share.expiresPrefix}{" "}
                  {formatDateLocalized(data.share.expiresAt, locale)}
                </p>
              </div>

              <a
                href={downloadUrl}
                download={data.file.originalName}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>{t.preview.downloadOriginal}</span>
              </a>
            </div>

            {/* Попередній перегляд */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
              {data.preview.kind === "pdf" && (
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <a
                      href={data.preview.inlineUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{t.preview.openPdfNewTab}</span>
                    </a>
                  </div>
                  <iframe
                    src={data.preview.inlineUrl}
                    title={data.file.originalName}
                    className="h-[72vh] w-full rounded-xl border border-slate-200 bg-white dark:border-slate-800"
                  />
                </div>
              )}

              {data.preview.kind === "image" && (
                <div className="flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={data.preview.inlineUrl}
                    alt={data.file.originalName}
                    className="max-h-[75vh] max-w-full rounded-lg object-contain"
                  />
                </div>
              )}

              {data.preview.kind === "docx" && (
                <div
                  className="mx-auto max-w-3xl space-y-3 text-sm leading-relaxed text-slate-800 dark:text-slate-200 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-semibold [&_ol]:list-decimal [&_ol]:pl-6 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:px-2.5 [&_td]:py-1.5 [&_ul]:list-disc [&_ul]:pl-6 dark:[&_td]:border-slate-700"
                  dangerouslySetInnerHTML={{ __html: data.preview.html }}
                />
              )}

              {data.preview.kind === "xlsx" && (
                <div className="space-y-4">
                  {data.preview.sheets.length > 1 && (
                    <div className="flex flex-wrap gap-2">
                      {data.preview.sheets.map((sheet, idx) => (
                        <button
                          key={sheet.name}
                          type="button"
                          onClick={() => setActiveSheetIdx(idx)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                            activeSheetIdx === idx
                              ? "bg-indigo-600 text-white"
                              : "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                          }`}
                        >
                          {sheet.name}
                        </button>
                      ))}
                    </div>
                  )}

                  {(() => {
                    const sheet = data.preview.sheets[activeSheetIdx];
                    if (!sheet || sheet.rows.length === 0) {
                      return (
                        <p className="text-center text-sm text-slate-500">
                          {t.preview.emptySheet}
                        </p>
                      );
                    }
                    const maxCols = sheet.rows.reduce(
                      (m, r) => Math.max(m, r.length),
                      0
                    );
                    return (
                      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                        <table className="min-w-full border-collapse text-left text-xs sm:text-sm">
                          <tbody>
                            {sheet.rows.map((row, rIdx) => (
                              <tr
                                key={rIdx}
                                className={
                                  rIdx === 0
                                    ? "bg-slate-100 font-semibold dark:bg-slate-800"
                                    : "border-t border-slate-200 dark:border-slate-800"
                                }
                              >
                                {Array.from({ length: maxCols }).map(
                                  (_, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className="whitespace-nowrap border-r border-slate-200 px-3 py-2 last:border-r-0 dark:border-slate-800"
                                    >
                                      {row[cIdx] ?? ""}
                                    </td>
                                  )
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  })()}
                </div>
              )}

              {data.preview.kind === "text" && (
                <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-4 font-mono text-xs sm:text-sm dark:bg-slate-950">
                  {data.preview.text}
                </pre>
              )}

              {data.preview.kind === "unsupported" && (
                <div className="py-8 text-center">
                  <FileQuestion className="mx-auto h-10 w-10 text-slate-400" />
                  <h2 className="mt-3 text-base font-semibold">
                    {t.preview.unsupportedTitle}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {data.preview.reason}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
