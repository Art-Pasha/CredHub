import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStorageProvider } from "@/lib/storage";
import { toPublicFile } from "@/lib/files";
import { buildFilePreview, detectPreviewStrategy } from "@/lib/preview";

interface RouteContext {
  params: Promise<{ token: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const { token } = await context.params;
  const link = await prisma.shareLink.findUnique({
    where: { token },
    include: { file: true },
  });

  if (!link) {
    return NextResponse.json(
      { error: "Посилання не знайдено" },
      { status: 404 }
    );
  }

  if (
    link.revokedAt !== null ||
    link.expiresAt.getTime() <= Date.now() ||
    link.file.deletedAt !== null
  ) {
    return NextResponse.json(
      { error: "Термін дії посилання минув або його відкликано" },
      { status: 410 }
    );
  }

  const storage = getStorageProvider();
  const strategy = detectPreviewStrategy(
    link.file.originalName,
    link.file.mimeType
  );
  const publicInlineUrl = `/api/share/${link.token}/download?inline=1`;

  try {
    if (strategy === "pdf" || strategy === "image") {
      const exists = await storage.exists(link.file.storageKey);
      if (!exists) {
        return NextResponse.json(
          { error: "Файл отсутствует в хранилище" },
          { status: 404 }
        );
      }

      const preview = await buildFilePreview({
        id: link.file.id,
        originalName: link.file.originalName,
        mimeType: link.file.mimeType,
        inlineUrlOverride: publicInlineUrl,
      });

      return NextResponse.json(
        {
          file: toPublicFile(link.file),
          preview,
          share: { expiresAt: link.expiresAt.toISOString() },
        },
        { status: 200 }
      );
    }

    const buffer = await storage.read(link.file.storageKey);
    const preview = await buildFilePreview({
      id: link.file.id,
      originalName: link.file.originalName,
      mimeType: link.file.mimeType,
      buffer,
      inlineUrlOverride: publicInlineUrl,
    });

    return NextResponse.json(
      {
        file: toPublicFile(link.file),
        preview,
        share: { expiresAt: link.expiresAt.toISOString() },
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Файл отсутствует в хранилище" },
      { status: 404 }
    );
  }
}
