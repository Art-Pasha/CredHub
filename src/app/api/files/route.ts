import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserRecord } from "@/lib/auth";
import { MAX_FILE_SIZE_BYTES, getStorageProvider } from "@/lib/storage";
import {
  CategoryCounts,
  buildFileOrderBy,
  detectFileCategory,
  getExpirationStatus,
  inferMimeType,
  normalizeCategoryFilter,
  normalizeSortOption,
  parseTags,
  toPublicFile,
} from "@/lib/files";

export async function GET(request: Request) {
  const user = await getAuthenticatedUserRecord(request);
  if (!user) {
    return NextResponse.json(
      { error: "Требуется авторизация" },
      { status: 401 }
    );
  }

  const url = new URL(request.url);
  const category = normalizeCategoryFilter(url.searchParams.get("category"));
  const searchQuery = (url.searchParams.get("q") || "").trim().toLowerCase();
  const favoritesOnly = url.searchParams.get("favorites") === "1";
  const trashOnly = url.searchParams.get("trash") === "1";
  const tagFilter = (url.searchParams.get("tag") || "").trim().toLowerCase();
  const expiryFilter = (url.searchParams.get("expiry") || "").trim().toLowerCase();
  const sort = normalizeSortOption(url.searchParams.get("sort"));

  const where: {
    userId: string;
    category?: string;
    nameLower?: { contains: string };
    isFavorite?: boolean;
    deletedAt: null | { not: null };
  } = {
    userId: user.id,
    deletedAt: trashOnly ? { not: null } : null,
  };

  if (!trashOnly && category !== "ALL") {
    where.category = category;
  }

  if (searchQuery.length > 0) {
    where.nameLower = { contains: searchQuery };
  }

  if (!trashOnly && favoritesOnly) {
    where.isFavorite = true;
  }

  const [records, allUserMeta] = await Promise.all([
    prisma.fileRecord.findMany({
      where,
      orderBy: trashOnly
        ? [{ deletedAt: "desc" }]
        : [{ isFavorite: "desc" }, buildFileOrderBy(sort)],
    }),
    prisma.fileRecord.findMany({
      where: { userId: user.id },
      select: {
        category: true,
        isFavorite: true,
        tags: true,
        expiresAt: true,
        deletedAt: true,
      },
    }),
  ]);

  const counts: CategoryCounts = {
    ALL: 0,
    PDF: 0,
    WORD: 0,
    EXCEL: 0,
    OTHER: 0,
  };
  let favoritesCount = 0;
  let expiringCount = 0;
  let trashCount = 0;
  const tagMap = new Map<string, string>();

  for (const row of allUserMeta) {
    if (row.deletedAt) {
      trashCount += 1;
      continue;
    }
    const key = normalizeCategoryFilter(row.category);
    if (key !== "ALL") {
      counts[key] += 1;
      counts.ALL += 1;
    }
    if (row.isFavorite) {
      favoritesCount += 1;
    }
    const exp = getExpirationStatus(row.expiresAt);
    if (exp.status === "expired" || exp.status === "expiring_soon") {
      expiringCount += 1;
    }
    for (const tag of parseTags(row.tags)) {
      const lower = tag.toLowerCase();
      if (!tagMap.has(lower)) {
        tagMap.set(lower, tag);
      }
    }
  }

  const availableTags = Array.from(tagMap.values()).sort((a, b) =>
    a.localeCompare(b, "uk")
  );

  let publicFiles = records.map(toPublicFile);
  if (!trashOnly && tagFilter.length > 0) {
    publicFiles = publicFiles.filter((file) =>
      file.tags.some((tag) => tag.toLowerCase() === tagFilter)
    );
  }
  if (!trashOnly && expiryFilter === "expiring") {
    publicFiles = publicFiles.filter(
      (file) =>
        file.expirationStatus === "expired" ||
        file.expirationStatus === "expiring_soon"
    );
  } else if (!trashOnly && expiryFilter === "expired") {
    publicFiles = publicFiles.filter(
      (file) => file.expirationStatus === "expired"
    );
  }

  return NextResponse.json(
    {
      files: publicFiles,
      counts,
      favoritesCount,
      expiringCount,
      trashCount,
      availableTags,
    },
    { status: 200 }
  );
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
      { error: "Ожидается multipart/form-data с файлом" },
      { status: 400 }
    );
  }

  const uploaded = formData.get("file");
  if (!(uploaded instanceof File) || uploaded.size === 0) {
    return NextResponse.json(
      { error: "Выберите непустой файл для загрузки" },
      { status: 400 }
    );
  }

  if (uploaded.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      { error: "Размер файла превышает допустимый лимит 5 МБ" },
      { status: 413 }
    );
  }

  const arrayBuffer = await uploaded.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (buffer.byteLength > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      { error: "Размер файла превышает допустимый лимит 5 МБ" },
      { status: 413 }
    );
  }

  const originalName = (uploaded.name || "document").trim() || "document";
  const mimeType = inferMimeType(originalName, uploaded.type);
  const category = detectFileCategory(originalName, mimeType);

  const storage = getStorageProvider();
  let saved;
  try {
    saved = await storage.save({
      buffer,
      originalName,
      mimeType,
      folder: `files/${user.id}`,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[api/files POST] Storage save failed:", message);
    return NextResponse.json(
      { error: `Ошибка сохранения файла в хранилище: ${message}` },
      { status: 500 }
    );
  }

  const record = await prisma.fileRecord.create({
    data: {
      originalName,
      nameLower: originalName.toLowerCase(),
      storageKey: saved.storageKey,
      category,
      mimeType,
      size: saved.size,
      userId: user.id,
    },
  });

  return NextResponse.json({ file: toPublicFile(record) }, { status: 201 });
}
