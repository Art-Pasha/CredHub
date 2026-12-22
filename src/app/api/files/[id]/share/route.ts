import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserRecord } from "@/lib/auth";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function toPublicShareLink(link: {
  id: string;
  token: string;
  expiresAt: Date;
  createdAt: Date;
}) {
  return {
    id: link.id,
    token: link.token,
    url: `/share/${link.token}`,
    expiresAt: link.expiresAt.toISOString(),
    createdAt: link.createdAt.toISOString(),
  };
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

  const links = await prisma.shareLink.findMany({
    where: {
      fileId: record.id,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(
    { links: links.map(toPublicShareLink) },
    { status: 200 }
  );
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
  if (record.deletedAt) {
    return NextResponse.json(
      { error: "Нельзя создать ссылку для файла в корзине" },
      { status: 400 }
    );
  }

  let expiresInHours = 168; // 7 днів за замовчуванням
  try {
    const body = (await request.json()) as Record<string, unknown>;
    if (
      typeof body.expiresInHours === "number" &&
      Number.isFinite(body.expiresInHours)
    ) {
      expiresInHours = Math.min(720, Math.max(1, Math.round(body.expiresInHours)));
    }
  } catch {
    // Порожнє тіло запиту — беремо 168 годин
  }

  const token = crypto.randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);

  const created = await prisma.shareLink.create({
    data: {
      token,
      fileId: record.id,
      expiresAt,
    },
  });

  return NextResponse.json(
    { link: toPublicShareLink(created) },
    { status: 201 }
  );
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
      { error: "Нет доступа к этому файлу" },
      { status: 403 }
    );
  }

  const url = new URL(request.url);
  const linkId = url.searchParams.get("linkId");

  const result = await prisma.shareLink.updateMany({
    where: {
      fileId: record.id,
      revokedAt: null,
      ...(linkId ? { id: linkId } : {}),
    },
    data: { revokedAt: new Date() },
  });

  return NextResponse.json(
    { ok: true, revokedCount: result.count },
    { status: 200 }
  );
}
