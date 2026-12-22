import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserRecord } from "@/lib/auth";
import { MAX_FILE_SIZE_BYTES, getStorageProvider } from "@/lib/storage";
import {
  CategoryCounts,
  detectFileCategory,
  inferMimeType,
  normalizeCategoryFilter,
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

  const where: {
    userId: string;
    category?: string;
    nameLower?: { contains: string };
  } = {
    userId: user.id,
  };

  if (category !== "ALL") {
    where.category = category;
  }

  if (searchQuery.length > 0) {
    where.nameLower = { contains: searchQuery };
  }

  const [records, grouped] = await Promise.all([
    prisma.fileRecord.findMany({
      where,
      orderBy: { createdAt: "desc" },
    }),
    prisma.fileRecord.groupBy({
      by: ["category"],
      where: { userId: user.id },
      _count: { _all: true },
    }),
  ]);

  const counts: CategoryCounts = {
    ALL: 0,
    PDF: 0,
    WORD: 0,
    EXCEL: 0,
    OTHER: 0,
  };

  for (const row of grouped) {
    const key = normalizeCategoryFilter(row.category);
    if (key !== "ALL") {
      counts[key] = row._count._all;
      counts.ALL += row._count._all;
    }
  }

  return NextResponse.json(
    {
      files: records.map(toPublicFile),
      counts,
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
  const saved = await storage.save({
    buffer,
    originalName,
    mimeType,
    folder: `files/${user.id}`,
  });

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
