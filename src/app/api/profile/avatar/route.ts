import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserRecord, toPublicUser } from "@/lib/auth";
import { MAX_FILE_SIZE_BYTES, getStorageProvider } from "@/lib/storage";

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_IMAGE_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
]);

export async function GET(request: Request) {
  const user = await getAuthenticatedUserRecord(request);
  if (!user) {
    return NextResponse.json(
      { error: "Требуется авторизация" },
      { status: 401 }
    );
  }

  if (!user.avatarStorageKey) {
    return NextResponse.json({ error: "Аватар не найден" }, { status: 404 });
  }

  try {
    const storage = getStorageProvider();
    const buffer = await storage.read(user.avatarStorageKey);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": user.avatarMimeType || "image/png",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Аватар не найден" }, { status: 404 });
  }
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUserRecord(request);
  if (!user) {
    return NextResponse.json(
      { error: "Требуется авторизация" },
      { status: 401 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Ожидается форма с файлом изображения" },
      { status: 400 }
    );
  }

  const uploaded = formData.get("avatar") ?? formData.get("file");
  if (!(uploaded instanceof File) || uploaded.size === 0) {
    return NextResponse.json(
      { error: "Выберите файл изображения" },
      { status: 400 }
    );
  }

  if (uploaded.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      { error: "Размер изображения превышает допустимый лимит 5 МБ" },
      { status: 413 }
    );
  }

  const mimeType = (uploaded.type || "").toLowerCase();
  const ext = path.extname(uploaded.name || "").toLowerCase();

  if (
    !ALLOWED_IMAGE_MIME_TYPES.has(mimeType) ||
    (ext && !ALLOWED_IMAGE_EXTENSIONS.has(ext))
  ) {
    return NextResponse.json(
      { error: "Допустимы только изображения (JPG, PNG, WebP, GIF)" },
      { status: 400 }
    );
  }

  const arrayBuffer = await uploaded.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (buffer.byteLength > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      { error: "Размер изображения превышает допустимый лимит 5 МБ" },
      { status: 413 }
    );
  }

  const storage = getStorageProvider();
  const saved = await storage.save({
    buffer,
    originalName: uploaded.name || "avatar.png",
    mimeType,
    folder: `avatars/${user.id}`,
  });

  const previousKey = user.avatarStorageKey;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      avatarStorageKey: saved.storageKey,
      avatarMimeType: mimeType,
    },
  });

  if (previousKey && previousKey !== saved.storageKey) {
    try {
      await storage.delete(previousKey);
    } catch {
      // Старый файл мог быть уже удалён
    }
  }

  return NextResponse.json({ user: toPublicUser(updated) }, { status: 200 });
}

export async function DELETE(request: Request) {
  const user = await getAuthenticatedUserRecord(request);
  if (!user) {
    return NextResponse.json(
      { error: "Требуется авторизация" },
      { status: 401 }
    );
  }

  const previousKey = user.avatarStorageKey;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      avatarStorageKey: null,
      avatarMimeType: null,
    },
  });

  if (previousKey) {
    try {
      await getStorageProvider().delete(previousKey);
    } catch {
      // Файл мог быть уже удалён
    }
  }

  return NextResponse.json({ user: toPublicUser(updated) }, { status: 200 });
}
