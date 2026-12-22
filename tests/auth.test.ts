import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import {
  clearTestDatabase,
  extractSessionCookie,
} from "./helpers/test-db";

describe("T3 — Серверная авторизация и сессии (SPEC F1)", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("регистрирует нового пользователя, хеширует пароль и устанавливает HTTP-only cookie сессии", async () => {
    const req = new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Иван Петров",
        email: "Ivan.Petrov@Example.com",
        password: "StrongPassword123",
      }),
    });

    const res = await registerPost(req);
    expect(res.status).toBe(201);

    const data = await res.json();
    expect(data.user).toMatchObject({
      name: "Иван Петров",
      email: "ivan.petrov@example.com",
    });
    expect(data.user.passwordHash).toBeUndefined();

    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("credhub_session=");
    expect(setCookie.toLowerCase()).toContain("httponly");

    // Проверяем в БД, что пароль сохранён только в виде хеша
    const dbUser = await prisma.user.findUnique({
      where: { email: "ivan.petrov@example.com" },
    });
    expect(dbUser).not.toBeNull();
    expect(dbUser?.passwordHash).not.toBe("StrongPassword123");
    expect(dbUser?.passwordHash.startsWith("$2")).toBe(true);
  });

  it("отклоняет повторную регистрацию с тем же email (409) и некорректные данные (400)", async () => {
    const firstReq = new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Анна",
        email: "anna@example.com",
        password: "password123",
      }),
    });
    expect((await registerPost(firstReq)).status).toBe(201);

    const duplicateReq = new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Анна 2",
        email: "ANNA@example.com",
        password: "password456",
      }),
    });
    expect((await registerPost(duplicateReq)).status).toBe(409);

    const badReq = new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "А",
        email: "not-an-email",
        password: "123",
      }),
    });
    expect((await registerPost(badReq)).status).toBe(400);
  });

  it("возвращает 401 для неавторизованного запроса и сохраняет сессию по HTTP-only cookie", async () => {
    const unauthRes = await meGet(
      new Request("http://localhost:3000/api/auth/me")
    );
    expect(unauthRes.status).toBe(401);

    const invalidCookieRes = await meGet(
      new Request("http://localhost:3000/api/auth/me", {
        headers: { cookie: "credhub_session=forged.invalid.token" },
      })
    );
    expect(invalidCookieRes.status).toBe(401);

    const regRes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Мария Сидорова",
          email: "maria@example.com",
          password: "secretPassword1",
        }),
      })
    );
    const sessionCookie = extractSessionCookie(regRes);
    expect(sessionCookie).toBeTruthy();

    const meRes = await meGet(
      new Request("http://localhost:3000/api/auth/me", {
        headers: { cookie: sessionCookie },
      })
    );
    expect(meRes.status).toBe(200);
    const meData = await meRes.json();
    expect(meData.user.email).toBe("maria@example.com");
    expect(meData.user.name).toBe("Мария Сидорова");
  });

  it("выполняет вход по верному паролю, отклоняет неверный пароль (401) и очищает cookie при выходе", async () => {
    await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Олег",
          email: "oleg@example.com",
          password: "MyPassword99",
        }),
      })
    );

    const wrongPassRes = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "oleg@example.com",
          password: "WrongPassword",
        }),
      })
    );
    expect(wrongPassRes.status).toBe(401);

    const okLoginRes = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "OLEG@example.com",
          password: "MyPassword99",
        }),
      })
    );
    expect(okLoginRes.status).toBe(200);
    const loginCookie = extractSessionCookie(okLoginRes);
    expect(loginCookie).toBeTruthy();

    const meAfterLogin = await meGet(
      new Request("http://localhost:3000/api/auth/me", {
        headers: { cookie: loginCookie },
      })
    );
    expect(meAfterLogin.status).toBe(200);

    const logoutRes = await logoutPost();
    expect(logoutRes.status).toBe(200);
    const clearCookie = logoutRes.headers.get("set-cookie") ?? "";
    expect(clearCookie).toContain("credhub_session=");
    expect(clearCookie.toLowerCase()).toContain("max-age=0");
  });
});
