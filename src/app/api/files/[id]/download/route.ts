import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserRecord } from "@/lib/auth";
import { getStorageProvider } from "@/lib/storage";
import { buildContentDisposition } from "@/lib/files";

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

  const url = new URL(request.url);
  const inline = url.searchParams.get("inline") === "1";

  try {
    const storage = getStorageProvider();
    const buffer = await storage.read(record.storageKey);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": record.mimeType || "application/octet-stream",
        "Content-Length": String(buffer.byteLength),
        "Content-Disposition": buildContentDisposition(
          record.originalName,
          inline ? "inline" : "attachment"
        ),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Файл отсутствует в хранилище" },
      { status: 404 }
    );
  }
}
