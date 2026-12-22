import bcrypt from "bcryptjs";
import type { User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  parseCookieValue,
  verifySessionToken,
} from "@/lib/session";

const BCRYPT_ROUNDS = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  createdAt: string;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(normalizeEmail(email));
}

export function validateUserName(name: unknown): string | null {
  if (typeof name !== "string") {
    return "Имя обязательно для заполнения";
  }
  const trimmed = name.trim();
  if (trimmed.length < 2) {
    return "Имя должно содержать минимум 2 символа";
  }
  if (trimmed.length > 100) {
    return "Имя не должно превышать 100 символов";
  }
  return null;
}

export function validatePassword(password: unknown): string | null {
  if (typeof password !== "string" || password.length < 6) {
    return "Пароль должен содержать минимум 6 символов";
  }
  if (password.length > 128) {
    return "Пароль не должен превышать 128 символов";
  }
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  return await bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  return await bcrypt.compare(password, passwordHash);
}

export function toPublicUser(
  user: Pick<
    User,
    "id" | "name" | "email" | "avatarStorageKey" | "createdAt" | "updatedAt"
  >
): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarStorageKey
      ? `/api/profile/avatar?v=${user.updatedAt.getTime()}`
      : null,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function getSessionUserId(
  request: Request
): Promise<string | null> {
  const token = parseCookieValue(
    request.headers.get("cookie"),
    SESSION_COOKIE_NAME
  );
  if (!token) return null;
  const payload = await verifySessionToken(token);
  return payload?.userId ?? null;
}

export async function getAuthenticatedUserRecord(
  request: Request
): Promise<User | null> {
  const userId = await getSessionUserId(request);
  if (!userId) return null;

  return await prisma.user.findUnique({
    where: { id: userId },
  });
}

export async function getAuthenticatedUser(
  request: Request
): Promise<PublicUser | null> {
  const user = await getAuthenticatedUserRecord(request);
  return user ? toPublicUser(user) : null;
}
