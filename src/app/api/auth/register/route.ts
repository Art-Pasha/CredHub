import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  hashPassword,
  isValidEmail,
  normalizeEmail,
  toPublicUser,
  validatePassword,
  validateUserName,
} from "@/lib/auth";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  getSessionCookieOptions,
} from "@/lib/session";
import { authRateLimiter, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  if (process.env.VITEST !== "true") {
    const limit = authRateLimiter.check(`register:${getClientIp(request)}`);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Слишком много попыток. Повторите позже" },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }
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

  const nameError = validateUserName(body.name);
  if (nameError) {
    return NextResponse.json({ error: nameError }, { status: 400 });
  }

  if (typeof body.email !== "string" || !isValidEmail(body.email)) {
    return NextResponse.json(
      { error: "Укажите корректный email" },
      { status: 400 }
    );
  }

  const passwordError = validatePassword(body.password);
  if (passwordError) {
    return NextResponse.json({ error: passwordError }, { status: 400 });
  }

  const name = (body.name as string).trim();
  const email = normalizeEmail(body.email);
  const password = body.password as string;

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existing) {
    return NextResponse.json(
      { error: "Пользователь с таким email уже зарегистрирован" },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(password);
  const createdUser = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash,
    },
  });

  const token = await createSessionToken(createdUser.id);
  const response = NextResponse.json(
    { user: toPublicUser(createdUser) },
    { status: 201 }
  );

  response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
  return response;
}
