import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedUserRecord,
  hashPassword,
  validatePassword,
  verifyPassword,
} from "@/lib/auth";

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

  if (typeof body.currentPassword !== "string" || body.currentPassword.length === 0) {
    return NextResponse.json(
      { error: "Введите текущий пароль" },
      { status: 400 }
    );
  }

  const newPasswordError = validatePassword(body.newPassword);
  if (newPasswordError) {
    return NextResponse.json({ error: newPasswordError }, { status: 400 });
  }

  const isCurrentValid = await verifyPassword(
    body.currentPassword,
    user.passwordHash
  );
  if (!isCurrentValid) {
    return NextResponse.json(
      { error: "Текущий пароль указан неверно" },
      { status: 400 }
    );
  }

  const nextHash = await hashPassword(body.newPassword as string);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: nextHash },
  });

  return NextResponse.json({ ok: true }, { status: 200 });
}
