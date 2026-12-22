import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  isValidEmail,
  normalizeEmail,
  toPublicUser,
  verifyPassword,
} from "@/lib/auth";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  getSessionCookieOptions,
} from "@/lib/session";
import { authRateLimiter, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  if (process.env.VITEST !== "true") {
    const limit = authRateLimiter.check(`login:${getClientIp(request)}`);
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

  if (
    typeof body.email !== "string" ||
    !isValidEmail(body.email) ||
    typeof body.password !== "string" ||
    body.password.length === 0
  ) {
    return NextResponse.json(
      { error: "Введите корректный email и пароль" },
      { status: 400 }
    );
  }

  const email = normalizeEmail(body.email);
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    return NextResponse.json(
      { error: "Неверный email или пароль" },
      { status: 401 }
    );
  }

  const isMatch = await verifyPassword(body.password, user.passwordHash);
  if (!isMatch) {
    return NextResponse.json(
      { error: "Неверный email или пароль" },
      { status: 401 }
    );
  }

  const token = await createSessionToken(user.id);
  const response = NextResponse.json(
    { user: toPublicUser(user) },
    { status: 200 }
  );

  response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
  return response;
}
