import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "credhub_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 дней

export interface SessionPayload {
  userId: string;
}

const DEV_FALLBACK_SECRET =
  "credhub-dev-fallback-secret-please-set-env-variable";
const MIN_PRODUCTION_SECRET_LENGTH = 32;

export function validateSessionSecret(
  secret: string | undefined,
  nodeEnv: string | undefined = process.env.NODE_ENV
): string {
  const trimmed = (secret || "").trim();
  if (nodeEnv === "production") {
    if (
      trimmed.length < MIN_PRODUCTION_SECRET_LENGTH ||
      trimmed === DEV_FALLBACK_SECRET ||
      trimmed.toLowerCase().includes("replace-with-") ||
      trimmed.toLowerCase().includes("change-in-production")
    ) {
      throw new Error(
        "SESSION_SECRET должен быть задан в production (минимум 32 случайных символа)"
      );
    }
    return trimmed;
  }
  return trimmed || DEV_FALLBACK_SECRET;
}

function getSecretKey(): Uint8Array {
  const secret = validateSessionSecret(
    process.env.SESSION_SECRET,
    process.env.NODE_ENV
  );
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(userId: string): Promise<string> {
  return await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
    });
    if (typeof payload.sub !== "string" || payload.sub.length === 0) {
      return null;
    }
    return { userId: payload.sub };
  } catch {
    return null;
  }
}

export function parseCookieValue(
  cookieHeader: string | null,
  name: string
): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      const rawValue = pair.slice(idx + 1).trim();
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }
  return null;
}

export function getSessionCookieOptions(maxAge = SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge,
  };
}
