"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  HardDrive,
  Loader2,
  Lock,
  Mail,
  Trash2,
  User,
} from "lucide-react";
import { DashboardShell, ShellUserInfo } from "@/components/DashboardShell";
import { useI18n } from "@/components/I18nProvider";
import { formatFileSizeLocalized, translateApiError } from "@/lib/i18n";
import type { FileCategory } from "@/lib/categories";

interface ProfileStorageStats {
  totalFiles: number;
  totalSize: number;
  byCategory: Record<FileCategory, { count: number; size: number }>;
}

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];

export default function ProfilePage() {
  const router = useRouter();
  const { locale, t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [user, setUser] = useState<ShellUserInfo | null>(null);
  const [stats, setStats] = useState<ProfileStorageStats | null>(null);
  const [loading, setLoading] = useState(true);

  // Особисті дані
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Аватарка
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarRemoving, setAvatarRemoving] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Пароль
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const res = await fetch("/api/profile", { cache: "no-store" });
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
            setName(data.user.name);
            setEmail(data.user.email);
            if (data.stats) {
              setStats(data.stats as ProfileStorageStats);
            }
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadProfile();
    return () => {
      active = false;
    };
  }, [router]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  };

  const handleAvatarChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setAvatarMessage(null);

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setAvatarMessage({
        type: "error",
        text: t.profile.avatarInvalidType,
      });
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarMessage({
        type: "error",
        text: t.profile.avatarTooLarge,
      });
      return;
    }

    setAvatarUploading(true);
    try {
      const formData = new FormData();
      formData.append("avatar", file);

      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setAvatarMessage({
          type: "error",
          text: translateApiError(
            data.error,
            locale,
            t.profile.avatarErrorFallback
          ),
        });
        return;
      }

      setUser({
        name: data.user.name,
        email: data.user.email,
        avatarUrl: data.user.avatarUrl,
      });
      setAvatarMessage({
        type: "success",
        text: t.profile.avatarSuccess,
      });
    } catch {
      setAvatarMessage({
        type: "error",
        text: t.profile.avatarNetworkError,
      });
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleAvatarDelete = async () => {
    setAvatarMessage(null);
    setAvatarRemoving(true);
    try {
      const res = await fetch("/api/profile/avatar", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAvatarMessage({
          type: "error",
          text: translateApiError(
            data.error,
            locale,
            t.viewAndStats.avatarRemoveError
          ),
        });
        return;
      }
      setUser({
        name: data.user.name,
        email: data.user.email,
        avatarUrl: data.user.avatarUrl,
      });
      setAvatarMessage({
        type: "success",
        text: t.viewAndStats.avatarRemoved,
      });
    } catch {
      setAvatarMessage({
        type: "error",
        text: t.profile.avatarNetworkError,
      });
    } finally {
      setAvatarRemoving(false);
    }
  };

  const handleProfileSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setProfileMessage(null);
    setProfileSaving(true);

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setProfileMessage({
          type: "error",
          text: translateApiError(
            data.error,
            locale,
            t.profile.profileErrorFallback
          ),
        });
        return;
      }

      setUser({
        name: data.user.name,
        email: data.user.email,
        avatarUrl: data.user.avatarUrl,
      });
      setName(data.user.name);
      setEmail(data.user.email);
      setProfileMessage({
        type: "success",
        text: t.profile.profileSuccess,
      });
    } catch {
      setProfileMessage({
        type: "error",
        text: t.profile.profileNetworkError,
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPasswordMessage(null);

    if (newPassword.length < 6) {
      setPasswordMessage({
        type: "error",
        text: t.profile.passwordTooShort,
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordMessage({
        type: "error",
        text: t.profile.passwordMismatch,
      });
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await fetch("/api/profile/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setPasswordMessage({
          type: "error",
          text: translateApiError(
            data.error,
            locale,
            t.profile.passwordErrorFallback
          ),
        });
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage({
        type: "success",
        text: t.profile.passwordSuccess,
      });
    } catch {
      setPasswordMessage({
        type: "error",
        text: t.profile.passwordNetworkError,
      });
    } finally {
      setPasswordSaving(false);
    }
  };

  const initials = (user?.name || "U")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <DashboardShell
      user={user}
      onLogout={handleLogout}
      onSelectCategory={() => router.push("/")}
      defaultSidebarCollapsed={true}
    >
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{t.profile.backToDocuments}</span>
            </Link>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              {t.profile.title}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {t.profile.subtitle}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 dark:border-slate-800 dark:bg-slate-900">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          </div>
        ) : (
          <>
            {/* Секція 0: Статистика сховища */}
            {stats && (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-2">
                  <HardDrive
                    className="h-5 w-5 text-indigo-600 dark:text-indigo-400"
                    aria-hidden="true"
                  />
                  <h2 className="text-lg font-semibold">
                    {t.viewAndStats.storageHeading}
                  </h2>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {t.viewAndStats.totalFilesLabel}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                      {stats.totalFiles}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {t.viewAndStats.totalSizeLabel}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                      {formatFileSizeLocalized(stats.totalSize, locale)}
                    </p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(["PDF", "WORD", "EXCEL", "OTHER"] as const).map((cat) => (
                    <div
                      key={cat}
                      className="rounded-xl border border-slate-200/80 px-3 py-2.5 text-xs dark:border-slate-800"
                    >
                      <p className="font-semibold text-slate-800 dark:text-slate-200">
                        {t.categories[cat].label}
                      </p>
                      <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                        {stats.byCategory[cat].count}{" "}
                        {t.viewAndStats.filesCountSuffix} ·{" "}
                        {formatFileSizeLocalized(
                          stats.byCategory[cat].size,
                          locale
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Секція 1: Аватар */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-lg font-semibold">
                {t.profile.avatarHeading}
              </h2>
              <div className="mt-4 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-indigo-50 text-xl font-bold text-indigo-700 dark:border-slate-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  {user?.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.avatarUrl}
                      alt={user.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{initials}</span>
                  )}
                </div>

                <div className="space-y-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleAvatarChange}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={avatarUploading || avatarRemoving}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {avatarUploading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Camera className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {avatarUploading
                          ? t.profile.uploadingAvatar
                          : t.profile.uploadAvatar}
                      </span>
                    </button>

                    {user?.avatarUrl && (
                      <button
                        type="button"
                        disabled={avatarUploading || avatarRemoving}
                        onClick={() => void handleAvatarDelete()}
                        className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-60 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        {avatarRemoving ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>
                          {avatarRemoving
                            ? t.viewAndStats.removingAvatar
                            : t.viewAndStats.removeAvatar}
                        </span>
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.profile.avatarHint}
                  </p>
                </div>
              </div>

              {avatarMessage && (
                <div
                  role="alert"
                  className={`mt-4 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
                    avatarMessage.type === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                      : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
                  }`}
                >
                  {avatarMessage.type === "success" && (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  )}
                  <span>{avatarMessage.text}</span>
                </div>
              )}
            </section>

            {/* Секція 2: Ім'я та Email */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-lg font-semibold">
                {t.profile.personalHeading}
              </h2>
              <form onSubmit={handleProfileSubmit} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="profile-name"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    {t.profile.nameLabel}
                  </label>
                  <div className="relative">
                    <User
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="profile-name"
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-4 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profile-email"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    {t.profile.emailLabel}
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="profile-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-4 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>

                {profileMessage && (
                  <div
                    role="alert"
                    className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
                      profileMessage.type === "success"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
                    }`}
                  >
                    {profileMessage.type === "success" && (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    )}
                    <span>{profileMessage.text}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={profileSaving}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-60"
                >
                  {profileSaving && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  <span>
                    {profileSaving
                      ? t.profile.savingChanges
                      : t.profile.saveChanges}
                  </span>
                </button>
              </form>
            </section>

            {/* Секція 3: Зміна пароля */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-lg font-semibold">
                {t.profile.passwordHeading}
              </h2>
              <form onSubmit={handlePasswordSubmit} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="current-password"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    {t.profile.currentPasswordLabel}
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="current-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-4 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="new-password"
                      className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t.profile.newPasswordLabel}
                    </label>
                    <input
                      id="new-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={t.profile.newPasswordPlaceholder}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="confirm-new-password"
                      className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t.profile.confirmNewPasswordLabel}
                    </label>
                    <input
                      id="confirm-new-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={t.profile.confirmNewPasswordPlaceholder}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>

                {passwordMessage && (
                  <div
                    role="alert"
                    className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
                      passwordMessage.type === "success"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
                    }`}
                  >
                    {passwordMessage.type === "success" && (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    )}
                    <span>{passwordMessage.text}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={passwordSaving}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  {passwordSaving && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  <span>
                    {passwordSaving
                      ? t.profile.updatingPassword
                      : t.profile.updatePassword}
                  </span>
                </button>
              </form>
            </section>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
