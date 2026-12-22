import { NextResponse } from "next/server";
import { getAuthenticatedUserRecord } from "@/lib/auth";
import { MAX_FILE_SIZE_BYTES, getStorageProvider } from "@/lib/storage";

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

  const originalName =
    typeof body.originalName === "string" ? body.originalName.trim() : "";
  const size = typeof body.size === "number" ? body.size : -1;

  if (!originalName || size <= 0) {
    return NextResponse.json(
      { error: "Выберите непустой файл для загрузки" },
      { status: 400 }
    );
  }

  if (size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      { error: "Размер файла превышает допустимый лимит 5 МБ" },
      { status: 413 }
    );
  }

  const storage = getStorageProvider();
  if (!storage.createSignedUploadUrl) {
    return NextResponse.json({ mode: "proxy" }, { status: 200 });
  }

  try {
    const signed = await storage.createSignedUploadUrl({
      originalName,
      folder: `files/${user.id}`,
    });

    return NextResponse.json(
      {
        mode: "direct",
        uploadUrl: signed.uploadUrl,
        storageKey: signed.storageKey,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[api/files/upload-url] Signed upload failed:", message);
    return NextResponse.json(
      {
        error: `Не удалось подготовить прямую загрузку в облачное хранилище: ${message}`,
      },
      { status: 500 }
    );
  }
}
