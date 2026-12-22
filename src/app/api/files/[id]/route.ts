import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserRecord } from "@/lib/auth";
import { getStorageProvider } from "@/lib/storage";
import { toPublicFile } from "@/lib/files";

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

  await prisma.fileRecord.delete({ where: { id: record.id } });

  const storage = getStorageProvider();
  await storage.delete(record.storageKey);

  return NextResponse.json({ ok: true, id: record.id }, { status: 200 });
}
