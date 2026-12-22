import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserRecord } from "@/lib/auth";
import { getStorageProvider } from "@/lib/storage";
import { toPublicFile } from "@/lib/files";
import { buildFilePreview, detectPreviewStrategy } from "@/lib/preview";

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

  const storage = getStorageProvider();
  const strategy = detectPreviewStrategy(record.originalName, record.mimeType);

  try {
    if (strategy === "pdf" || strategy === "image") {
      const exists = await storage.exists(record.storageKey);
      if (!exists) {
        return NextResponse.json(
          { error: "Файл отсутствует в хранилище" },
          { status: 404 }
        );
      }

      const preview = await buildFilePreview({
        id: record.id,
        originalName: record.originalName,
        mimeType: record.mimeType,
      });

      return NextResponse.json(
        { file: toPublicFile(record), preview },
        { status: 200 }
      );
    }

    const buffer = await storage.read(record.storageKey);
    const preview = await buildFilePreview({
      id: record.id,
      originalName: record.originalName,
      mimeType: record.mimeType,
      buffer,
    });

    return NextResponse.json(
      { file: toPublicFile(record), preview },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Файл отсутствует в хранилище" },
      { status: 404 }
    );
  }
}
