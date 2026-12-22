import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserRecord } from "@/lib/auth";
import { getStorageProvider } from "@/lib/storage";

export async function DELETE(request: Request) {
  const user = await getAuthenticatedUserRecord(request);
  if (!user) {
    return NextResponse.json(
      { error: "Требуется авторизация" },
      { status: 401 }
    );
  }

  const trashed = await prisma.fileRecord.findMany({
    where: {
      userId: user.id,
      deletedAt: { not: null },
    },
    select: { id: true, storageKey: true },
  });

  if (trashed.length === 0) {
    return NextResponse.json({ ok: true, deletedCount: 0 }, { status: 200 });
  }

  await prisma.fileRecord.deleteMany({
    where: {
      userId: user.id,
      deletedAt: { not: null },
    },
  });

  const storage = getStorageProvider();
  for (const item of trashed) {
    try {
      await storage.delete(item.storageKey);
    } catch {
      // Файл мог быть уже удалён
    }
  }

  return NextResponse.json(
    { ok: true, deletedCount: trashed.length },
    { status: 200 }
  );
}
