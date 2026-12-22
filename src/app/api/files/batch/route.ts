import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserRecord } from "@/lib/auth";
import { getStorageProvider } from "@/lib/storage";

const MAX_BATCH_IDS = 100;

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

  const action = body.action;
  if (action !== "trash" && action !== "restore" && action !== "delete") {
    return NextResponse.json(
      { error: "Недопустимое пакетное действие" },
      { status: 400 }
    );
  }

  if (
    !Array.isArray(body.ids) ||
    body.ids.length === 0 ||
    body.ids.length > MAX_BATCH_IDS ||
    !body.ids.every((id) => typeof id === "string" && id.trim().length > 0)
  ) {
    return NextResponse.json(
      { error: "Передайте корректный список идентификаторов файлов" },
      { status: 400 }
    );
  }

  const uniqueIds = Array.from(new Set(body.ids as string[]));

  if (action === "trash") {
    const result = await prisma.fileRecord.updateMany({
      where: {
        id: { in: uniqueIds },
        userId: user.id,
        deletedAt: null,
      },
      data: { deletedAt: new Date() },
    });
    return NextResponse.json(
      { ok: true, affectedCount: result.count },
      { status: 200 }
    );
  }

  if (action === "restore") {
    const result = await prisma.fileRecord.updateMany({
      where: {
        id: { in: uniqueIds },
        userId: user.id,
        deletedAt: { not: null },
      },
      data: { deletedAt: null },
    });
    return NextResponse.json(
      { ok: true, affectedCount: result.count },
      { status: 200 }
    );
  }

  // action === "delete" (окончательное удаление выбранных файлов владельца)
  const ownedFiles = await prisma.fileRecord.findMany({
    where: {
      id: { in: uniqueIds },
      userId: user.id,
    },
    select: { id: true, storageKey: true },
  });

  if (ownedFiles.length === 0) {
    return NextResponse.json({ ok: true, affectedCount: 0 }, { status: 200 });
  }

  await prisma.fileRecord.deleteMany({
    where: {
      id: { in: ownedFiles.map((f) => f.id) },
      userId: user.id,
    },
  });

  const storage = getStorageProvider();
  for (const item of ownedFiles) {
    try {
      await storage.delete(item.storageKey);
    } catch {
      // Файл мог быть уже удалён
    }
  }

  return NextResponse.json(
    { ok: true, affectedCount: ownedFiles.length },
    { status: 200 }
  );
}
