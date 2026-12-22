import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { getStorageProvider } from "@/lib/storage";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { GET as filesGet, POST as filesPost } from "@/app/api/files/route";
import { DELETE as fileDelete } from "@/app/api/files/[id]/route";
import { POST as fileRestorePost } from "@/app/api/files/[id]/restore/route";
import { DELETE as emptyTrashDelete } from "@/app/api/files/trash/route";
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
    new File([Buffer.from(`content-${name}`)], name, {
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

describe("T14 — Корзина: мягкое удаление, восстановление и очистка (SPEC F12)", () => {
  let tempStorageDir: string;
  let prevStorageDir: string | undefined;

  beforeEach(async () => {
    await clearTestDatabase();
    tempStorageDir = await fs.mkdtemp(
      path.join(os.tmpdir(), "credhub-trash-test-")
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

  it("перемещает файл в корзину (soft=1), скрывает из основного списка, сохраняет в хранилище и восстанавливает через /restore", async () => {
    const alice = await registerUser("Аліса", "alice-trash@example.com");
    const bob = await registerUser("Боб", "bob-trash@example.com");

    const file = await uploadFile(alice.cookie, "Важливий_диплом.pdf");
    const dbInitial = await prisma.fileRecord.findUnique({
      where: { id: file.id },
    });
    const storageKey = dbInitial!.storageKey;

    // Мягкое удаление (?soft=1)
    const softDel = await fileDelete(
      new Request(`http://localhost:3000/api/files/${file.id}?soft=1`, {
        method: "DELETE",
        headers: { cookie: alice.cookie },
      }),
      { params: Promise.resolve({ id: file.id }) }
    );
    expect(softDel.status).toBe(200);
    expect((await softDel.json()).trashed).toBe(true);

    // Физический файл остаётся на диске
    expect(await getStorageProvider().exists(storageKey)).toBe(true);

    // В основном списке пусто, но trashCount === 1
    const mainList = await filesGet(
      new Request("http://localhost:3000/api/files", {
        headers: { cookie: alice.cookie },
      })
    );
    const mainData = await mainList.json();
    expect(mainData.files).toHaveLength(0);
    expect(mainData.trashCount).toBe(1);

    // В корзине (?trash=1) файл отображается
    const trashList = await filesGet(
      new Request("http://localhost:3000/api/files?trash=1", {
        headers: { cookie: alice.cookie },
      })
    );
    const trashData = await trashList.json();
    expect(trashData.files).toHaveLength(1);
    expect(trashData.files[0].id).toBe(file.id);
    expect(trashData.files[0].deletedAt).toBeTruthy();

    // Чужой пользователь не может восстановить чужой файл (403)
    const bobRestore = await fileRestorePost(
      new Request(`http://localhost:3000/api/files/${file.id}/restore`, {
        method: "POST",
        headers: { cookie: bob.cookie },
      }),
      { params: Promise.resolve({ id: file.id }) }
    );
    expect(bobRestore.status).toBe(403);

    // Владелец восстанавливает файл
    const aliceRestore = await fileRestorePost(
      new Request(`http://localhost:3000/api/files/${file.id}/restore`, {
        method: "POST",
        headers: { cookie: alice.cookie },
      }),
      { params: Promise.resolve({ id: file.id }) }
    );
    expect(aliceRestore.status).toBe(200);

    const restoredMain = await filesGet(
      new Request("http://localhost:3000/api/files", {
        headers: { cookie: alice.cookie },
      })
    );
    const restoredData = await restoredMain.json();
    expect(restoredData.files).toHaveLength(1);
    expect(restoredData.trashCount).toBe(0);
  });

  it("очищает корзину текущего пользователя (DELETE /api/files/trash), не затрагивая активные и чужие файлы", async () => {
    const alice = await registerUser("Аліса", "alice-empty@example.com");
    const bob = await registerUser("Боб", "bob-empty@example.com");

    const activeAlice = await uploadFile(alice.cookie, "Активний.pdf");
    const trashedAlice = await uploadFile(alice.cookie, "У_кошику_Аліси.pdf");
    const trashedBob = await uploadFile(bob.cookie, "У_кошику_Боба.pdf");

    const trashedAliceKey = (
      await prisma.fileRecord.findUnique({ where: { id: trashedAlice.id } })
    )!.storageKey;
    const trashedBobKey = (
      await prisma.fileRecord.findUnique({ where: { id: trashedBob.id } })
    )!.storageKey;

    await fileDelete(
      new Request(`http://localhost:3000/api/files/${trashedAlice.id}?soft=1`, {
        method: "DELETE",
        headers: { cookie: alice.cookie },
      }),
      { params: Promise.resolve({ id: trashedAlice.id }) }
    );
    await fileDelete(
      new Request(`http://localhost:3000/api/files/${trashedBob.id}?soft=1`, {
        method: "DELETE",
        headers: { cookie: bob.cookie },
      }),
      { params: Promise.resolve({ id: trashedBob.id }) }
    );

    // Алиса очищает свою корзину
    const emptyRes = await emptyTrashDelete(
      new Request("http://localhost:3000/api/files/trash", {
        method: "DELETE",
        headers: { cookie: alice.cookie },
      })
    );
    expect(emptyRes.status).toBe(200);
    expect((await emptyRes.json()).deletedCount).toBe(1);

    // Удалён только файл в корзине Алисы (из БД и с диска)
    expect(
      await prisma.fileRecord.findUnique({ where: { id: trashedAlice.id } })
    ).toBeNull();
    expect(await getStorageProvider().exists(trashedAliceKey)).toBe(false);

    // Активный файл Алисы и корзина Боба не тронуты
    expect(
      await prisma.fileRecord.findUnique({ where: { id: activeAlice.id } })
    ).not.toBeNull();
    expect(
      await prisma.fileRecord.findUnique({ where: { id: trashedBob.id } })
    ).not.toBeNull();
    expect(await getStorageProvider().exists(trashedBobKey)).toBe(true);
  });
});
