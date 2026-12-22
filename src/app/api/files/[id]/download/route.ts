import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserRecord } from "@/lib/auth";
import { getStorageProvider } from "@/lib/storage";
import { buildContentDisposition, isSafeInlineMimeType } from "@/lib/files";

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
  const requestedInline = url.searchParams.get("inline") === "1";
  const allowInline =
    requestedInline && isSafeInlineMimeType(record.mimeType);

  try {
    const storage = getStorageProvider();
    const buffer = await storage.read(record.storageKey);

    const headers: Record<string, string> = {
      "Content-Type": record.mimeType || "application/octet-stream",
      "Content-Length": String(buffer.byteLength),
      "Content-Disposition": buildContentDisposition(
        record.originalName,
        allowInline ? "inline" : "attachment"
      ),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    };

    if (allowInline) {
      headers["Content-Security-Policy"] = "default-src 'none'; sandbox";
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers,
    });
  } catch {
    return NextResponse.json(
      { error: "Файл отсутствует в хранилище" },
      { status: 404 }
    );
  }
}
