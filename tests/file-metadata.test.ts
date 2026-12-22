import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { parseTags } from "@/lib/files";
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
    new File([Buffer.from("sample-content")], name, {
      type: "application/pdf",
    })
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

describe("T11 — Переименование, заметки, теги и избранное (SPEC F9)", () => {
  let tempStorageDir: string;
  let prevStorageDir: string | undefined;

  beforeEach(async () => {
    await clearTestDatabase();
    tempStorageDir = await fs.mkdtemp(
      path.join(os.tmpdir(), "credhub-meta-test-")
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

  it("нормализует и очищает список тегов (удаляет #, дубликаты и пустые)", () => {
    expect(parseTags(" #ВНЗ, курси , внз , , #2026 ")).toEqual([
      "ВНЗ",
      "курси",
      "2026",
    ]);
    expect(parseTags(["Робота", "#робота", "  "])).toEqual(["Робота"]);
  });

  it("обновляет название, описание, теги и избранное через PATCH и защищает от чужих пользователей (401/403)", async () => {
    const alice = await registerUser("Аліса", "alice-meta@example.com");
    const bob = await registerUser("Боб", "bob-meta@example.com");

    const file = await uploadFile(alice.cookie, "scan_001.pdf");

    // Без авторизации -> 401
    expect(
      (
        await filePatch(
          new Request(`http://localhost:3000/api/files/${file.id}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ originalName: "Hack.pdf" }),
          }),
          { params: Promise.resolve({ id: file.id }) }
        )
      ).status
    ).toBe(401);

    // Чужой пользователь -> 403
    expect(
      (
        await filePatch(
          new Request(`http://localhost:3000/api/files/${file.id}`, {
            method: "PATCH",
            headers: {
              "content-type": "application/json",
              cookie: bob.cookie,
            },
            body: JSON.stringify({ originalName: "Stolen.pdf" }),
          }),
          { params: Promise.resolve({ id: file.id }) }
        )
      ).status
    ).toBe(403);

    // Владелец обновляет все метаданные
    const patchRes = await filePatch(
      new Request(`http://localhost:3000/api/files/${file.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          cookie: alice.cookie,
        },
        body: JSON.stringify({
          originalName: "Диплом магістра КПІ.pdf",
          description: "Отримано з відзнакою у 2026 році",
          tags: ["ВНЗ", "Диплом", "2026"],
          isFavorite: true,
        }),
      }),
      { params: Promise.resolve({ id: file.id }) }
    );
    expect(patchRes.status).toBe(200);
    const updated = (await patchRes.json()).file;
    expect(updated.originalName).toBe("Диплом магістра КПІ.pdf");
    expect(updated.description).toBe("Отримано з відзнакою у 2026 році");
    expect(updated.tags).toEqual(["ВНЗ", "Диплом", "2026"]);
    expect(updated.isFavorite).toBe(true);

    // Поиск сразу находит по новому названию
    const searchRes = await filesGet(
      new Request(
        `http://localhost:3000/api/files?q=${encodeURIComponent("кпі")}`,
        { headers: { cookie: alice.cookie } }
      )
    );
    const searchData = await searchRes.json();
    expect(searchData.files).toHaveLength(1);
    expect(searchData.files[0].id).toBe(file.id);
  });

  it("поднимает избранные документы вверх списка, фильтрует по favorites=1 и tag, возвращает availableTags", async () => {
    const { cookie } = await registerUser("Олена", "olena@example.com");

    const first = await uploadFile(cookie, "Перший.pdf");
    const second = await uploadFile(cookie, "Другий.pdf");

    // Закрепляем первый файл и добавляем теги обоим
    await filePatch(
      new Request(`http://localhost:3000/api/files/${first.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({
          isFavorite: true,
          tags: ["ВНЗ", "2026"],
        }),
      }),
      { params: Promise.resolve({ id: first.id }) }
    );
    await filePatch(
      new Request(`http://localhost:3000/api/files/${second.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({
          tags: ["Курси"],
        }),
      }),
      { params: Promise.resolve({ id: second.id }) }
    );

    // В общем списке закреплённый (первый) должен идти выше более нового второго
    const allRes = await filesGet(
      new Request("http://localhost:3000/api/files", { headers: { cookie } })
    );
    const allData = await allRes.json();
    expect(allData.files[0].id).toBe(first.id);
    expect(allData.favoritesCount).toBe(1);
    expect(allData.availableTags).toEqual(["2026", "ВНЗ", "Курси"]);

    // Фильтр только избранные
    const favRes = await filesGet(
      new Request("http://localhost:3000/api/files?favorites=1", {
        headers: { cookie },
      })
    );
    const favData = await favRes.json();
    expect(favData.files).toHaveLength(1);
    expect(favData.files[0].id).toBe(first.id);

    // Фильтр по тегу (регистронезависимый)
    const tagRes = await filesGet(
      new Request(
        `http://localhost:3000/api/files?tag=${encodeURIComponent("курси")}`,
        { headers: { cookie } }
      )
    );
    const tagData = await tagRes.json();
    expect(tagData.files).toHaveLength(1);
    expect(tagData.files[0].id).toBe(second.id);
  });
});
