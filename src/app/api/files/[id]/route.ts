import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserRecord } from "@/lib/auth";
import { getStorageProvider } from "@/lib/storage";
import { parseTags, serializeTags, toPublicFile } from "@/lib/files";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const user = await getAuthenticatedUserRecord(request);
  if (!user) {
    return NextResponse.json(
      { error: "Требуется авторизация" },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const record = await prisma.fileRecord.findUnique({ where: { id } });

  if (!record) {
    return NextResponse.json({ error: "Файл не найден" }, { status: 404 });
  }

  if (record.userId !== user.id) {
    return NextResponse.json(
      { error: "Нет доступа к этому файлу" },
      { status: 403 }
    );
  }

  return NextResponse.json({ file: toPublicFile(record) }, { status: 200 });
}

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getAuthenticatedUserRecord(request);
  if (!user) {
    return NextResponse.json(
      { error: "Требуется авторизация" },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const record = await prisma.fileRecord.findUnique({ where: { id } });

  if (!record) {
    return NextResponse.json({ error: "Файл не найден" }, { status: 404 });
  }

  if (record.userId !== user.id) {
    return NextResponse.json(
      { error: "Нет доступа к этому файлу" },
      { status: 403 }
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

  const updateData: {
    originalName?: string;
    nameLower?: string;
    description?: string | null;
    tags?: string;
    isFavorite?: boolean;
    expiresAt?: Date | null;
  } = {};

  if (body.originalName !== undefined) {
    if (typeof body.originalName !== "string") {
      return NextResponse.json(
        { error: "Некорректное название файла" },
        { status: 400 }
      );
    }
    const trimmedName = body.originalName.trim();
    if (trimmedName.length === 0 || trimmedName.length > 200) {
      return NextResponse.json(
        { error: "Название файла должно содержать от 1 до 200 символов" },
        { status: 400 }
      );
    }
    updateData.originalName = trimmedName;
    updateData.nameLower = trimmedName.toLowerCase();
  }

  if (body.description !== undefined) {
    if (body.description === null || body.description === "") {
      updateData.description = null;
    } else if (typeof body.description === "string") {
      const trimmedDesc = body.description.trim();
      if (trimmedDesc.length > 500) {
        return NextResponse.json(
          { error: "Описание не должно превышать 500 символов" },
          { status: 400 }
        );
      }
      updateData.description = trimmedDesc || null;
    } else {
      return NextResponse.json(
        { error: "Некорректный формат описания" },
        { status: 400 }
      );
    }
  }

  if (body.tags !== undefined) {
    if (
      typeof body.tags === "string" ||
      (Array.isArray(body.tags) &&
        body.tags.every((item) => typeof item === "string"))
    ) {
      const parsed = parseTags(body.tags as string | string[]);
      updateData.tags = serializeTags(parsed);
    } else {
      return NextResponse.json(
        { error: "Некорректный формат тегов" },
        { status: 400 }
      );
    }
  }

  if (body.isFavorite !== undefined) {
    if (typeof body.isFavorite !== "boolean") {
      return NextResponse.json(
        { error: "Некорректное значение избранного" },
        { status: 400 }
      );
    }
    updateData.isFavorite = body.isFavorite;
  }

  if (body.expiresAt !== undefined) {
    if (body.expiresAt === null || body.expiresAt === "") {
      updateData.expiresAt = null;
    } else if (typeof body.expiresAt === "string") {
      const parsed = new Date(body.expiresAt);
      if (Number.isNaN(parsed.getTime())) {
        return NextResponse.json(
          { error: "Некорректная дата срока действия" },
          { status: 400 }
        );
      }
      updateData.expiresAt = parsed;
    } else {
      return NextResponse.json(
        { error: "Некорректная дата срока действия" },
        { status: 400 }
      );
    }
  }

  const updated = await prisma.fileRecord.update({
    where: { id: record.id },
    data: updateData,
  });

  return NextResponse.json({ file: toPublicFile(updated) }, { status: 200 });
}

export async function DELETE(request: Request, context: RouteContext) {
  const user = await getAuthenticatedUserRecord(request);
  if (!user) {
    return NextResponse.json(
      { error: "Требуется авторизация" },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const record = await prisma.fileRecord.findUnique({ where: { id } });

  if (!record) {
    return NextResponse.json({ error: "Файл не найден" }, { status: 404 });
  }

  if (record.userId !== user.id) {
    return NextResponse.json(
      { error: "Нет прав на удаление этого файла" },
      { status: 403 }
    );
  }

  const url = new URL(request.url);
  const soft = url.searchParams.get("soft") === "1";

  if (soft) {
    const updated = await prisma.fileRecord.update({
      where: { id: record.id },
      data: { deletedAt: new Date() },
    });
    return NextResponse.json(
      { ok: true, id: updated.id, trashed: true, file: toPublicFile(updated) },
      { status: 200 }
    );
  }

  await prisma.fileRecord.delete({ where: { id: record.id } });

  const storage = getStorageProvider();
  await storage.delete(record.storageKey);

  return NextResponse.json({ ok: true, id: record.id }, { status: 200 });
}
