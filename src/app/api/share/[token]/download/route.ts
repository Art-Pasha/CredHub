import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStorageProvider } from "@/lib/storage";
import { buildContentDisposition, isSafeInlineMimeType } from "@/lib/files";

interface RouteContext {
  params: Promise<{ token: string }>;
}

export async function GET(request: Request, context: RouteContext) {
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

  const url = new URL(request.url);
  const requestedInline = url.searchParams.get("inline") === "1";
  const allowInline =
    requestedInline && isSafeInlineMimeType(link.file.mimeType);

  try {
    const buffer = await getStorageProvider().read(link.file.storageKey);

    const headers: Record<string, string> = {
      "Content-Type": link.file.mimeType || "application/octet-stream",
      "Content-Length": String(buffer.byteLength),
      "Content-Disposition": buildContentDisposition(
        link.file.originalName,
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
