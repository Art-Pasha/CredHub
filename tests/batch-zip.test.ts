import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { buildZipArchive } from "@/lib/zip";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { GET as filesGet, POST as filesPost } from "@/app/api/files/route";
import { POST as batchPost } from "@/app/api/files/batch/route";
import { POST as batchZipPost } from "@/app/api/files/batch-zip/route";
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

async function uploadFile(cookie: string, name: string, content: string) {
  const form = new FormData();
  form.append(
    "file",
    new File([Buffer.from(content, "utf-8")], name, {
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

describe("T15 — Пакетные операции и скачивание ZIP-архивом (SPEC F13)", () => {
  let tempStorageDir: string;
  let prevStorageDir: string | undefined;

  beforeEach(async () => {
    await clearTestDatabase();
    tempStorageDir = await fs.mkdtemp(
      path.join(os.tmpdir(), "credhub-zip-test-")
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

  it("собирает валидный ZIP-архив с поддержкой UTF-8 имён и дедупликацией дубликатов", () => {
    const zip = buildZipArchive([
      { name: "Диплом.pdf", data: Buffer.from("PDF-ONE", "utf-8") },
      { name: "Диплом.pdf", data: Buffer.from("PDF-TWO", "utf-8") },
    ]);

    // Сигнатура локального заголовка PK\x03\x04
    expect(zip.readUInt32LE(0)).toBe(0x04034b50);
    // Количество записей в EOCD (2 файла)
    expect(zip.readUInt16LE(zip.length - 12)).toBe(2);
    // Оба имени и оба содержимых присутствуют в архиве
    const asUtf8 = zip.toString("utf-8");
    expect(asUtf8).toContain("Диплом.pdf");
    expect(asUtf8).toContain("Диплом (2).pdf");
    expect(asUtf8).toContain("PDF-ONE");
    expect(asUtf8).toContain("PDF-TWO");
  });

  it("упаковывает выбранные файлы владельца в ZIP и запрещает доступ к чужим файлам (401/403)", async () => {
    expect(
      (
        await batchZipPost(
          new Request("http://localhost:3000/api/files/batch-zip", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ ids: ["x"] }),
          })
        )
      ).status
    ).toBe(401);

    const alice = await registerUser("Аліса", "alice-zip@example.com");
    const bob = await registerUser("Боб", "bob-zip@example.com");

    const f1 = await uploadFile(alice.cookie, "Диплом_1.pdf", "CONTENT_ALPHA");
    const f2 = await uploadFile(alice.cookie, "Сертифікат_2.pdf", "CONTENT_BETA");
    const bobFile = await uploadFile(bob.cookie, "Чужий.pdf", "SECRET_BOB");

    // Попытка Алисы включить чужой файл Боба -> 403
    const forbiddenRes = await batchZipPost(
      new Request("http://localhost:3000/api/files/batch-zip", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: alice.cookie },
        body: JSON.stringify({ ids: [f1.id, bobFile.id] }),
      })
    );
    expect(forbiddenRes.status).toBe(403);

    // Успешный ZIP двух файлов Алисы
    const okRes = await batchZipPost(
      new Request("http://localhost:3000/api/files/batch-zip", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: alice.cookie },
        body: JSON.stringify({ ids: [f1.id, f2.id] }),
      })
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("content-type")).toBe("application/zip");
    const zipBuf = Buffer.from(await okRes.arrayBuffer());
    expect(zipBuf.readUInt32LE(0)).toBe(0x04034b50);
    expect(zipBuf.toString("utf-8")).toContain("CONTENT_ALPHA");
    expect(zipBuf.toString("utf-8")).toContain("CONTENT_BETA");
  });

  it("массово перемещает файлы в корзину и восстанавливает их через POST /api/files/batch без влияния на чужие файлы", async () => {
    const alice = await registerUser("Аліса", "alice-batch@example.com");
    const bob = await registerUser("Боб", "bob-batch@example.com");

    const a1 = await uploadFile(alice.cookie, "A1.pdf", "a1");
    const a2 = await uploadFile(alice.cookie, "A2.pdf", "a2");
    const b1 = await uploadFile(bob.cookie, "B1.pdf", "b1");

    // Алиса отправляет A1, A2 и пытается подсунуть B1 -> затронуты только её 2 файла
    const trashRes = await batchPost(
      new Request("http://localhost:3000/api/files/batch", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: alice.cookie },
        body: JSON.stringify({ action: "trash", ids: [a1.id, a2.id, b1.id] }),
      })
    );
    expect(trashRes.status).toBe(200);
    expect((await trashRes.json()).affectedCount).toBe(2);

    // У Алисы 0 активных и 2 в корзине; у Боба B1 всё ещё активен
    const aliceMain = await (
      await filesGet(
        new Request("http://localhost:3000/api/files", {
          headers: { cookie: alice.cookie },
        })
      )
    ).json();
    expect(aliceMain.files).toHaveLength(0);
    expect(aliceMain.trashCount).toBe(2);

    const bobMain = await (
      await filesGet(
        new Request("http://localhost:3000/api/files", {
          headers: { cookie: bob.cookie },
        })
      )
    ).json();
    expect(bobMain.files).toHaveLength(1);

    // Массовое восстановление
    const restoreRes = await batchPost(
      new Request("http://localhost:3000/api/files/batch", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: alice.cookie },
        body: JSON.stringify({ action: "restore", ids: [a1.id, a2.id] }),
      })
    );
    expect(restoreRes.status).toBe(200);
    expect((await restoreRes.json()).affectedCount).toBe(2);
  });
});
