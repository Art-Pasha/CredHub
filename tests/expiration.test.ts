import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { getExpirationStatus } from "@/lib/files";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { GET as filesGet, POST as filesPost } from "@/app/api/files/route";
import { PATCH as filePatch } from "@/app/api/files/[id]/route";
import { clearTestDatabase, extractSessionCookie } from "./helpers/test-db";

async function registerUser(name: string, email: string) {
  const res = await registerPost(
    new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, email, password: "Password123!" }),
    })
  );
  return { cookie: extractSessionCookie(res), user: (await res.json()).user };
}

async function uploadFile(cookie: string, name: string) {
  const form = new FormData();
  form.append(
    "file",
    new File([Buffer.from("cert")], name, { type: "application/pdf" })
  );
  const res = await filesPost(
    new Request("http://localhost:3000/api/files", {
      method: "POST",
      headers: { cookie },
      body: form,
    })
  );
  return (await res.json()).file;
}

describe("T13 — Срок действия документов и напоминания (SPEC F11)", () => {
  let tempStorageDir: string;
  let prevStorageDir: string | undefined;

  beforeEach(async () => {
    await clearTestDatabase();
    tempStorageDir = await fs.mkdtemp(
      path.join(os.tmpdir(), "credhub-expiry-test-")
    );
    prevStorageDir = process.env.STORAGE_LOCAL_DIR;
    process.env.STORAGE_LOCAL_DIR = tempStorageDir;
  });

  afterEach(async () => {
    if (prevStorageDir === undefined) {
      delete process.env.STORAGE_LOCAL_DIR;
    } else {
      process.env.STORAGE_LOCAL_DIR = prevStorageDir;
    }
    await fs.rm(tempStorageDir, { recursive: true, force: true });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("корректно вычисляет статус срока действия: none, expired, expiring_soon, valid", () => {
    const now = new Date("2026-06-15T12:00:00.000Z");

    expect(getExpirationStatus(null, now)).toEqual({
      status: "none",
      daysLeft: null,
    });
    expect(getExpirationStatus("2026-06-10", now).status).toBe("expired");
    expect(getExpirationStatus("2026-06-25", now)).toEqual({
      status: "expiring_soon",
      daysLeft: 10,
    });
    expect(getExpirationStatus("2026-10-01", now).status).toBe("valid");
  });

  it("сохраняет, очищает и валидирует expiresAt через PATCH, фильтрует ?expiry= и считает expiringCount", async () => {
    const { cookie } = await registerUser("Максим", "maksym@example.com");

    const fExpired = await uploadFile(cookie, "Прострочений.pdf");
    const fSoon = await uploadFile(cookie, "Спливає.pdf");
    const fValid = await uploadFile(cookie, "Актуальний.pdf");

    // Некорректная дата -> 400
    const badRes = await filePatch(
      new Request(`http://localhost:3000/api/files/${fExpired.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ expiresAt: "not-a-date" }),
      }),
      { params: Promise.resolve({ id: fExpired.id }) }
    );
    expect(badRes.status).toBe(400);

    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const pastDate = new Date(now - 5 * dayMs).toISOString().slice(0, 10);
    const soonDate = new Date(now + 10 * dayMs).toISOString().slice(0, 10);
    const futureDate = new Date(now + 120 * dayMs).toISOString().slice(0, 10);

    const p1 = await filePatch(
      new Request(`http://localhost:3000/api/files/${fExpired.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ expiresAt: pastDate }),
      }),
      { params: Promise.resolve({ id: fExpired.id }) }
    );
    expect(p1.status).toBe(200);
    expect((await p1.json()).file.expirationStatus).toBe("expired");

    const p2 = await filePatch(
      new Request(`http://localhost:3000/api/files/${fSoon.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ expiresAt: soonDate }),
      }),
      { params: Promise.resolve({ id: fSoon.id }) }
    );
    expect(p2.status).toBe(200);
    expect((await p2.json()).file.expirationStatus).toBe("expiring_soon");

    const p3 = await filePatch(
      new Request(`http://localhost:3000/api/files/${fValid.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ expiresAt: futureDate }),
      }),
      { params: Promise.resolve({ id: fValid.id }) }
    );
    expect(p3.status).toBe(200);
    expect((await p3.json()).file.expirationStatus).toBe("valid");

    // Фильтр ?expiry=expiring возвращает просроченные + истекающие скоро (2 файла)
    const expRes = await filesGet(
      new Request("http://localhost:3000/api/files?expiry=expiring", {
        headers: { cookie },
      })
    );
    const expData = await expRes.json();
    expect(expData.files).toHaveLength(2);
    expect(expData.expiringCount).toBe(2);

    // Очистка срока действия
    const clearRes = await filePatch(
      new Request(`http://localhost:3000/api/files/${fSoon.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ expiresAt: null }),
      }),
      { params: Promise.resolve({ id: fSoon.id }) }
    );
    expect(clearRes.status).toBe(200);
    const clearedFile = (await clearRes.json()).file;
    expect(clearedFile.expiresAt).toBeNull();
    expect(clearedFile.expirationStatus).toBe("none");
  });
});
