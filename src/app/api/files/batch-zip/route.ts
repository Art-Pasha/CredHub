import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserRecord } from "@/lib/auth";
import { getStorageProvider } from "@/lib/storage";
import { buildZipArchive } from "@/lib/zip";

const MAX_ZIP_FILES = 50;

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

  if (
    !Array.isArray(body.ids) ||
    body.ids.length === 0 ||
    body.ids.length > MAX_ZIP_FILES ||
    !body.ids.every((id) => typeof id === "string" && id.trim().length > 0)
  ) {
    return NextResponse.json(
      { error: "Выберите от 1 до 50 файлов для архивации" },
      { status: 400 }
    );
  }

  const uniqueIds = Array.from(new Set(body.ids as string[]));

  const records = await prisma.fileRecord.findMany({
    where: {
      id: { in: uniqueIds },
      deletedAt: null,
    },
  });

  if (records.length === 0) {
    return NextResponse.json({ error: "Файлы не найдены" }, { status: 404 });
  }

  if (records.some((record) => record.userId !== user.id)) {
    return NextResponse.json(
      { error: "Нет доступа к одному или нескольким выбранным файлам" },
      { status: 403 }
    );
  }

  const storage = getStorageProvider();
  const entries: Array<{ name: string; data: Buffer }> = [];

  for (const record of records) {
    try {
      const data = await storage.read(record.storageKey);
      entries.push({ name: record.originalName, data });
    } catch {
      // Пропускаем физически отсутствующий файл
    }
  }

  if (entries.length === 0) {
    return NextResponse.json(
      { error: "Файлы отсутствуют в хранилище" },
      { status: 404 }
    );
  }

  const zipBuffer = buildZipArchive(entries);

  return new NextResponse(new Uint8Array(zipBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(zipBuffer.byteLength),
      "Content-Disposition": 'attachment; filename="credhub-documents.zip"',
      "Cache-Control": "private, no-store",
    },
  });
}
