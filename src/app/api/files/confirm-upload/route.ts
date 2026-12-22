import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserRecord } from "@/lib/auth";
import { MAX_FILE_SIZE_BYTES, getStorageProvider } from "@/lib/storage";
import {
  detectFileCategory,
  inferMimeType,
  toPublicFile,
} from "@/lib/files";

export async function POST(request: Request) {
  const user = await getAuthenticatedUserRecord(request);
  if (!user) {
    return NextResponse.json(
      { error: "Требуется авторизация" },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Некорректный формат запроса" },
      { status: 400 }
    );
  }

  const storageKey =
    typeof body.storageKey === "string" ? body.storageKey.trim() : "";
  const originalName =
    typeof body.originalName === "string" ? body.originalName.trim() : "";
  const mimeTypeInput =
    typeof body.mimeType === "string" ? body.mimeType : "";
  const size = typeof body.size === "number" ? body.size : -1;

  if (!storageKey || !originalName || size <= 0) {
    return NextResponse.json(
      { error: "Некорректные метаданные загруженного файла" },
      { status: 400 }
    );
  }

  // Гарантируем, что пользователь может подтвердить только файл в своей папке
  if (!storageKey.startsWith(`files/${user.id}/`) || storageKey.includes("..")) {
    return NextResponse.json(
      { error: "Нет доступа к этому файлу" },
      { status: 403 }
    );
  }

  if (size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      { error: "Размер файла превышает допустимый лимит 5 МБ" },
      { status: 413 }
    );
  }

  const storage = getStorageProvider();
  const exists = await storage.exists(storageKey);
  if (!exists) {
    return NextResponse.json(
      { error: "Файл не найден в хранилище" },
      { status: 400 }
    );
  }

  const mimeType = inferMimeType(originalName, mimeTypeInput);
  const category = detectFileCategory(originalName, mimeType);

  const record = await prisma.fileRecord.create({
    data: {
      originalName,
      nameLower: originalName.toLowerCase(),
      storageKey,
      category,
      mimeType,
      size: Math.round(size),
      userId: user.id,
    },
  });

  return NextResponse.json({ file: toPublicFile(record) }, { status: 201 });
}
