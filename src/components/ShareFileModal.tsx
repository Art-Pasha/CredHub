"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Trash2,
  X,
} from "lucide-react";
import type { PublicFile } from "@/lib/files";
import { useI18n } from "@/components/I18nProvider";
import { formatDateLocalized } from "@/lib/i18n";

interface ShareLinkDto {
  id: string;
  token: string;
  url: string;
  expiresAt: string;
  createdAt: string;
}

export interface ShareFileModalProps {
  file: PublicFile | null;
  onClose: () => void;
}

export function ShareFileModal({ file, onClose }: ShareFileModalProps) {
  const { locale, t } = useI18n();
  const [links, setLinks] = useState<ShareLinkDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [hours, setHours] = useState(168);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadLinks = useCallback(async (fileId: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/files/${fileId}/share`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setLinks((data.links as ShareLinkDto[]) || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!file) {
      setLinks([]);
      return;
    }
    void loadLinks(file.id);
  }, [file, loadLinks]);

  useEffect(() => {
    if (!file) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [file, onClose]);

  if (!file) return null;

  const handleCreate = async () => {
    setCreating(true);
    try {
      const res = await fetch(`/api/files/${file.id}/share`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ expiresInHours: hours }),
      });
      if (res.ok) {
        await loadLinks(file.id);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (linkId: string) => {
    const res = await fetch(
      `/api/files/${file.id}/share?linkId=${encodeURIComponent(linkId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setLinks((prev) => prev.filter((item) => item.id !== linkId));
    }
  };

  const handleCopy = async (link: ShareLinkDto) => {
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${link.url}`
        : link.url;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(link.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2
              id="share-modal-title"
              className="text-lg font-semibold text-slate-900 dark:text-white"
            >
              {t.share.modalTitle}
            </h2>
            <p className="mt-0.5 truncate text-xs font-medium text-indigo-600 dark:text-indigo-400">
              {file.originalName}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t.share.modalSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.preview.closeAria}
            className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Створення нового посилання */}
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor="share-duration"
              className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {t.share.durationLabel}
            </label>
            <select
              id="share-duration"
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value={24}>{t.share.duration24h}</option>
              <option value={72}>{t.share.duration3d}</option>
              <option value={168}>{t.share.duration7d}</option>
              <option value={720}>{t.share.duration30d}</option>
            </select>
          </div>

          <button
            type="button"
            disabled={creating}
            onClick={() => void handleCreate()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Link2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {creating ? t.share.creatingButton : t.share.createButton}
            </span>
          </button>
        </div>

        {/* Список активних посилань */}
        <div className="mt-6">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t.share.activeLinksHeading}
          </h3>

          {loading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            </div>
          ) : links.length === 0 ? (
            <p className="mt-2 rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              {t.share.noLinks}
            </p>
          ) : (
            <div className="mt-2 max-h-56 space-y-2 overflow-y-auto">
              {links.map((link) => (
                <div
                  key={link.id}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-xs text-slate-800 dark:text-slate-200">
                      {link.url}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {t.share.expiresPrefix}{" "}
                      {formatDateLocalized(link.expiresAt, locale)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopy(link)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      {copiedId === link.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {copiedId === link.id
                          ? t.share.copiedButton
                          : t.share.copyButton}
                      </span>
                    </button>

                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>

                    <button
                      type="button"
                      onClick={() => void handleRevoke(link.id)}
                      title={t.share.revokeButton}
                      className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
