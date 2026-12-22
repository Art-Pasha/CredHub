import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserRecord } from "@/lib/auth";
import { toPublicFile } from "@/lib/files";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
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

  const restored = await prisma.fileRecord.update({
    where: { id: record.id },
    data: { deletedAt: null },
  });

  return NextResponse.json({ file: toPublicFile(restored) }, { status: 200 });
}
