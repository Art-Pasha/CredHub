import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { getStorageProvider } from "@/lib/storage";
import { normalizeSortOption } from "@/lib/files";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { GET as filesGet, POST as filesPost } from "@/app/api/files/route";
import { GET as profileGet } from "@/app/api/profile/route";
import {
  DELETE as avatarDelete,
  GET as avatarGet,
  POST as avatarPost,
} from "@/app/api/profile/avatar/route";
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

async function uploadFile(
  cookie: string,
  name: string,
  size: number,
  mimeType: string
) {
  const form = new FormData();
  form.append(
    "file",
    new File([new Uint8Array(size)], name, { type: mimeType })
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

describe("T12 — Сортировка файлов, статистика профиля и удаление аватара (SPEC F10)", () => {
  let tempStorageDir: string;
  let prevStorageDir: string | undefined;

  beforeEach(async () => {
    await clearTestDatabase();
    tempStorageDir = await fs.mkdtemp(
      path.join(os.tmpdir(), "credhub-t12-test-")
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

  it("сортирует файлы по названию и размеру через параметр ?sort=", async () => {
    expect(normalizeSortOption(null)).toBe("newest");
    expect(normalizeSortOption("size_desc")).toBe("size_desc");
    expect(normalizeSortOption("unknown")).toBe("newest");

    const { cookie } = await registerUser("Тарас", "taras@example.com");

    await uploadFile(cookie, "Бета.pdf", 500, "application/pdf");
    await uploadFile(cookie, "Альфа.pdf", 2000, "application/pdf");
    await uploadFile(cookie, "Гамма.pdf", 100, "application/pdf");

    const byNameAsc = await filesGet(
      new Request("http://localhost:3000/api/files?sort=name_asc", {
        headers: { cookie },
      })
    );
    expect(
      (await byNameAsc.json()).files.map(
        (f: { originalName: string }) => f.originalName
      )
    ).toEqual(["Альфа.pdf", "Бета.pdf", "Гамма.pdf"]);

    const bySizeDesc = await filesGet(
      new Request("http://localhost:3000/api/files?sort=size_desc", {
        headers: { cookie },
      })
    );
    expect(
      (await bySizeDesc.json()).files.map((f: { size: number }) => f.size)
    ).toEqual([2000, 500, 100]);

    const bySizeAsc = await filesGet(
      new Request("http://localhost:3000/api/files?sort=size_asc", {
        headers: { cookie },
      })
    );
    expect(
      (await bySizeAsc.json()).files.map((f: { size: number }) => f.size)
    ).toEqual([100, 500, 2000]);
  });

  it("возвращает статистику занятого места и количества файлов по категориям в GET /api/profile", async () => {
    const user1 = await registerUser("Ірина", "iryna@example.com");
    const user2 = await registerUser("Петро", "petro@example.com");

    await uploadFile(user1.cookie, "doc1.pdf", 1200, "application/pdf");
    await uploadFile(user1.cookie, "doc2.pdf", 800, "application/pdf");
    await uploadFile(user1.cookie, "photo.png", 3000, "image/png");
    await uploadFile(user2.cookie, "other-user.pdf", 9999, "application/pdf");

    const res = await profileGet(
      new Request("http://localhost:3000/api/profile", {
        headers: { cookie: user1.cookie },
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.stats).toEqual({
      totalFiles: 3,
      totalSize: 5000,
      byCategory: {
        PDF: { count: 2, size: 2000 },
        WORD: { count: 0, size: 0 },
        EXCEL: { count: 0, size: 0 },
        OTHER: { count: 1, size: 3000 },
      },
    });
  });

  it("удаляет аватар профиля из БД и физического хранилища через DELETE /api/profile/avatar", async () => {
    // Без авторизации -> 401
    expect(
      (
        await avatarDelete(
          new Request("http://localhost:3000/api/profile/avatar", {
            method: "DELETE",
          })
        )
      ).status
    ).toBe(401);

    const { cookie, user } = await registerUser("Софія", "sofia@example.com");

    const form = new FormData();
    form.append(
      "avatar",
      new File([Buffer.from([137, 80, 78, 71, 13, 10])], "ava.png", {
        type: "image/png",
      })
    );
    const upRes = await avatarPost(
      new Request("http://localhost:3000/api/profile/avatar", {
        method: "POST",
        headers: { cookie },
        body: form,
      })
    );
    expect(upRes.status).toBe(200);

    const dbBefore = await prisma.user.findUnique({ where: { id: user.id } });
    const oldKey = dbBefore?.avatarStorageKey ?? "";
    expect(oldKey).toBeTruthy();

    const delRes = await avatarDelete(
      new Request("http://localhost:3000/api/profile/avatar", {
        method: "DELETE",
        headers: { cookie },
      })
    );
    expect(delRes.status).toBe(200);
    const delData = await delRes.json();
    expect(delData.user.avatarUrl).toBeNull();

    expect(await getStorageProvider().exists(oldKey)).toBe(false);

    const getAfter = await avatarGet(
      new Request("http://localhost:3000/api/profile/avatar", {
        headers: { cookie },
      })
    );
    expect(getAfter.status).toBe(404);
  });
});
