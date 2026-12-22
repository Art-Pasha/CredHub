"use client";

import React, { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, UploadCloud } from "lucide-react";
import { validateUploadFile } from "@/lib/dashboard-helpers";

export interface FileUploadZoneProps {
  onUploadComplete: () => void;
}

function uploadSingleFileWithProgress(
  file: File,
  onProgress: (percent: number) => void
): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append("file", file);

    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });

    xhr.addEventListener("load", () => {
      try {
        const data = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress(100);
          resolve({ ok: true });
        } else {
          resolve({
            ok: false,
            error: data.error || `Ошибка загрузки (код ${xhr.status})`,
          });
        }
      } catch {
        resolve({
          ok: xhr.status >= 200 && xhr.status < 300,
          error: "Неожиданный ответ сервера при загрузке",
        });
      }
    });

    xhr.addEventListener("error", () => {
      resolve({
        ok: false,
        error: "Ошибка сети при загрузке файла. Попробуйте ещё раз.",
      });
    });

    xhr.open("POST", "/api/files");
    xhr.send(formData);
  });
}

export function FileUploadZone({ onUploadComplete }: FileUploadZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [currentFileName, setCurrentFileName] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setStatusMessage(null);
    setUploading(true);

    let uploadedCount = 0;
    const errors: string[] = [];

    for (const file of files) {
      const clientError = validateUploadFile(file);
      if (clientError) {
        errors.push(clientError);
        continue;
      }

      setCurrentFileName(file.name);
      setProgress(0);
      const result = await uploadSingleFileWithProgress(file, setProgress);
      if (result.ok) {
        uploadedCount += 1;
      } else if (result.error) {
        errors.push(`${file.name}: ${result.error}`);
      }
    }

    setUploading(false);
    setCurrentFileName(null);
    setProgress(0);

    if (uploadedCount > 0) {
      onUploadComplete();
    }

    if (errors.length > 0) {
      setStatusMessage({
        type: "error",
        text: errors.join(" "),
      });
    } else if (uploadedCount > 0) {
      setStatusMessage({
        type: "success",
        text:
          uploadedCount === 1
            ? "Файл успешно загружен и распределён по категории."
            : `Успешно загружено файлов: ${uploadedCount}.`,
      });
    }
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      void processFiles(event.target.files);
    }
    event.target.value = "";
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (!uploading && event.dataTransfer.files?.length) {
      void processFiles(event.dataTransfer.files);
    }
  };

  return (
    <section aria-label="Загрузка документов" className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!uploading) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors sm:p-6 ${
          dragging
            ? "border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/30"
            : "border-slate-300 bg-white hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-500"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          onChange={handleInputChange}
          disabled={uploading}
          className="hidden"
          aria-label="Выбрать файлы для загрузки"
        />

        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
          {uploading ? (
            <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
          ) : (
            <UploadCloud className="h-6 w-6" aria-hidden="true" />
          )}
        </div>

        <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
          {uploading
            ? `Загрузка: ${currentFileName ?? "файл"}...`
            : "Перетащите файлы сюда или выберите на устройстве"}
        </h2>

        <p className="mx-auto mt-1 max-w-lg text-xs text-slate-500 sm:text-sm dark:text-slate-400">
          PDF, Word (.doc, .docx), Excel (.xls, .xlsx), изображения, текст и
          прочие документы. Максимальный размер одного файла — 5 МБ.
        </p>

        {uploading ? (
          <div className="mx-auto mt-4 max-w-sm">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
              {progress}%
            </p>
          </div>
        ) : (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900"
            >
              <UploadCloud className="h-4 w-4" aria-hidden="true" />
              <span>Выбрать файлы</span>
            </button>
          </div>
        )}
      </div>

      {statusMessage && (
        <div
          role="alert"
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            statusMessage.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
          }`}
        >
          {statusMessage.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}
    </section>
  );
}
