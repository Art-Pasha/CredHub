import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedUserRecord,
  isValidEmail,
  normalizeEmail,
  toPublicUser,
  validateUserName,
} from "@/lib/auth";
import { normalizeCategoryFilter } from "@/lib/files";
import type { FileCategory } from "@/lib/categories";

export interface ProfileStorageStats {
  totalFiles: number;
  totalSize: number;
  byCategory: Record<FileCategory, { count: number; size: number }>;
}

export async function GET(request: Request) {
  const user = await getAuthenticatedUserRecord(request);
  if (!user) {
    return NextResponse.json(
      { error: "Требуется авторизация" },
      { status: 401 }
    );
  }

  const files = await prisma.fileRecord.findMany({
    where: { userId: user.id, deletedAt: null },
    select: { category: true, size: true },
  });

  const stats: ProfileStorageStats = {
    totalFiles: 0,
    totalSize: 0,
    byCategory: {
      PDF: { count: 0, size: 0 },
      WORD: { count: 0, size: 0 },
      EXCEL: { count: 0, size: 0 },
      OTHER: { count: 0, size: 0 },
    },
  };

  for (const file of files) {
    const cat = normalizeCategoryFilter(file.category);
    if (cat !== "ALL") {
      stats.byCategory[cat].count += 1;
      stats.byCategory[cat].size += file.size;
      stats.totalFiles += 1;
      stats.totalSize += file.size;
    }
  }

  return NextResponse.json(
    { user: toPublicUser(user), stats },
    { status: 200 }
  );
}

export async function PATCH(request: Request) {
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

  const nameError = validateUserName(body.name);
  if (nameError) {
    return NextResponse.json({ error: nameError }, { status: 400 });
  }

  if (typeof body.email !== "string" || !isValidEmail(body.email)) {
    return NextResponse.json(
      { error: "Укажите корректный email" },
      { status: 400 }
    );
  }

  const nextName = (body.name as string).trim();
  const nextEmail = normalizeEmail(body.email);

  if (nextEmail !== user.email) {
    const existing = await prisma.user.findUnique({
      where: { email: nextEmail },
      select: { id: true },
    });

    if (existing && existing.id !== user.id) {
      return NextResponse.json(
        { error: "Этот email уже используется другим пользователем" },
        { status: 409 }
      );
    }
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      name: nextName,
      email: nextEmail,
    },
  });

  return NextResponse.json({ user: toPublicUser(updated) }, { status: 200 });
}
