import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { MAX_FILE_SIZE_BYTES, getStorageProvider } from "@/lib/storage";
import { SESSION_COOKIE_NAME, createSessionToken } from "@/lib/session";
import { middleware } from "@/middleware";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import { PATCH as profilePatch } from "@/app/api/profile/route";
import { POST as passwordPost } from "@/app/api/profile/password/route";
import {
  GET as avatarGet,
  POST as avatarPost,
} from "@/app/api/profile/avatar/route";
import { GET as filesGet, POST as filesPost } from "@/app/api/files/route";
import {
  DELETE as fileDelete,
  GET as fileGet,
} from "@/app/api/files/[id]/route";
import { GET as fileDownloadGet } from "@/app/api/files/[id]/download/route";
import { GET as filePreviewGet } from "@/app/api/files/[id]/preview/route";
import { clearTestDatabase, extractSessionCookie } from "./helpers/test-db";

async function uploadFile(
  cookie: string,
  name: string,
  content: Buffer | Uint8Array,
  mimeType: string
) {
  const form = new FormData();
  form.append("file", new File([content], name, { type: mimeType }));
  return await filesPost(
    new Request("http://localhost:3000/api/files", {
      method: "POST",
      headers: { cookie },
      body: form,
    })
  );
}

describe("T8 — Сквозные автотесты серверной логики и изоляции данных (SPEC F1–F6)", () => {
  let tempStorageDir: string;
  let prevStorageDir: string | undefined;

  beforeEach(async () => {
    await clearTestDatabase();
    tempStorageDir = await fs.mkdtemp(
      path.join(os.tmpdir(), "credhub-e2e-test-")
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

  it("выполняет полный жизненный цикл пользователя: регистрация, профиль, пароль, вход, загрузка, поиск, скачивание и удаление", async () => {
    // 1. Регистрация
    const regRes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Алексей Смирнов",
          email: "alex@example.com",
          password: "InitialPassword1",
        }),
      })
    );
    expect(regRes.status).toBe(201);
    let cookie = extractSessionCookie(regRes);

    // 2. Обновление имени и email; сессия остаётся активной с обновлёнными данными
    const patchRes = await profilePatch(
      new Request("http://localhost:3000/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({
          name: "Алексей Игоревич",
          email: "alex.new@example.com",
        }),
      })
    );
    expect(patchRes.status).toBe(200);

    const meRes = await meGet(
      new Request("http://localhost:3000/api/auth/me", {
        headers: { cookie },
      })
    );
    expect(meRes.status).toBe(200);
    expect((await meRes.json()).user).toMatchObject({
      name: "Алексей Игоревич",
      email: "alex.new@example.com",
    });

    // 3. Загрузка аватарки
    const avatarForm = new FormData();
    avatarForm.append(
      "avatar",
      new File([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])], "ava.png", {
        type: "image/png",
      })
    );
    const avaRes = await avatarPost(
      new Request("http://localhost:3000/api/profile/avatar", {
        method: "POST",
        headers: { cookie },
        body: avatarForm,
      })
    );
    expect(avaRes.status).toBe(200);

    // 4. Смена пароля -> выход -> отказ со старым паролем -> вход с новым email и новым паролем
    const passRes = await passwordPost(
      new Request("http://localhost:3000/api/profile/password", {
        method: "POST",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({
          currentPassword: "InitialPassword1",
          newPassword: "UpdatedPassword2",
        }),
      })
    );
    expect(passRes.status).toBe(200);

    const outRes = await logoutPost();
    expect(outRes.status).toBe(200);

    const badLogin = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "alex.new@example.com",
          password: "InitialPassword1",
        }),
      })
    );
    expect(badLogin.status).toBe(401);

    const goodLogin = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "alex.new@example.com",
          password: "UpdatedPassword2",
        }),
      })
    );
    expect(goodLogin.status).toBe(200);
    cookie = extractSessionCookie(goodLogin);

    // 5. Проверка отклонения пустого файла (400) и файла > 5 МБ (413)
    const emptyRes = await uploadFile(
      cookie,
      "empty.pdf",
      Buffer.alloc(0),
      "application/pdf"
    );
    expect(emptyRes.status).toBe(400);

    const overLimitRes = await uploadFile(
      cookie,
      "over-5mb.pdf",
      new Uint8Array(MAX_FILE_SIZE_BYTES + 10),
      "application/pdf"
    );
    expect(overLimitRes.status).toBe(413);

    // 6. Загрузка файлов во все 4 категории
    const pdfPayload = Buffer.from("%PDF-1.7 diploma-binary-content", "utf-8");
    const pdfUpload = await uploadFile(
      cookie,
      "Диплом Магистра.pdf",
      pdfPayload,
      "application/pdf"
    );
    expect(pdfUpload.status).toBe(201);
    const pdfFile = (await pdfUpload.json()).file;

    expect(
      (
        await uploadFile(
          cookie,
          "Резюме_2026.docx",
          Buffer.from("word-placeholder"),
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )
      ).status
    ).toBe(201);
    expect(
      (
        await uploadFile(
          cookie,
          "Оценки_Магистратура.xlsx",
          Buffer.from("excel-placeholder"),
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )
      ).status
    ).toBe(201);
    expect(
      (
        await uploadFile(
          cookie,
          "Заметка_диплом.txt",
          Buffer.from("Текст заметки"),
          "text/plain"
        )
      ).status
    ).toBe(201);

    // 7. Фильтрация и поиск
    const searchRes = await filesGet(
      new Request(
        `http://localhost:3000/api/files?q=${encodeURIComponent("ДИПЛОМ")}`,
        { headers: { cookie } }
      )
    );
    const searchData = await searchRes.json();
    expect(searchData.files).toHaveLength(2);
    expect(searchData.counts).toEqual({
      ALL: 4,
      PDF: 1,
      WORD: 1,
      EXCEL: 1,
      OTHER: 1,
    });

    const pdfOnlySearch = await filesGet(
      new Request(
        `http://localhost:3000/api/files?category=PDF&q=${encodeURIComponent("диплом")}`,
        { headers: { cookie } }
      )
    );
    expect((await pdfOnlySearch.json()).files).toHaveLength(1);

    // 8. Скачивание оригинала и удаление
    const downloadRes = await fileDownloadGet(
      new Request(`http://localhost:3000/api/files/${pdfFile.id}/download`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: pdfFile.id }) }
    );
    expect(downloadRes.status).toBe(200);
    expect(
      Buffer.compare(Buffer.from(await downloadRes.arrayBuffer()), pdfPayload)
    ).toBe(0);

    const dbRecord = await prisma.fileRecord.findUnique({
      where: { id: pdfFile.id },
    });
    expect(dbRecord).not.toBeNull();

    const delRes = await fileDelete(
      new Request(`http://localhost:3000/api/files/${pdfFile.id}`, {
        method: "DELETE",
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: pdfFile.id }) }
    );
    expect(delRes.status).toBe(200);
    expect(await getStorageProvider().exists(dbRecord!.storageKey)).toBe(false);

    const afterDeleteList = await filesGet(
      new Request("http://localhost:3000/api/files", { headers: { cookie } })
    );
    expect((await afterDeleteList.json()).counts).toEqual({
      ALL: 3,
      PDF: 0,
      WORD: 1,
      EXCEL: 1,
      OTHER: 1,
    });
  });

  it("гарантирует строгую изоляцию файлов, профилей и 404 для несуществующих ID", async () => {
    const userARes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Пользователь A",
          email: "user-a@example.com",
          password: "PasswordA1!",
        }),
      })
    );
    const cookieA = extractSessionCookie(userARes);

    const userBRes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Пользователь B",
          email: "user-b@example.com",
          password: "PasswordB1!",
        }),
      })
    );
    const cookieB = extractSessionCookie(userBRes);

    // Пользователь A загружает файл и аватар
    const uploadA = await uploadFile(
      cookieA,
      "Секретный_сертификат.pdf",
      Buffer.from("%PDF-1.4 private"),
      "application/pdf"
    );
    const fileA = (await uploadA.json()).file;

    const avaForm = new FormData();
    avaForm.append(
      "avatar",
      new File([Buffer.from([137, 80, 78, 71])], "a.png", {
        type: "image/png",
      })
    );
    await avatarPost(
      new Request("http://localhost:3000/api/profile/avatar", {
        method: "POST",
        headers: { cookie: cookieA },
        body: avaForm,
      })
    );

    // Пользователь B не видит файлы и аватар A
    const listB = await filesGet(
      new Request("http://localhost:3000/api/files", {
        headers: { cookie: cookieB },
      })
    );
    const listBData = await listB.json();
    expect(listBData.files).toHaveLength(0);
    expect(listBData.counts.ALL).toBe(0);

    const avatarB = await avatarGet(
      new Request("http://localhost:3000/api/profile/avatar", {
        headers: { cookie: cookieB },
      })
    );
    expect(avatarB.status).toBe(404);

    // Все операции B над файлом A -> 403
    expect(
      (
        await fileGet(
          new Request(`http://localhost:3000/api/files/${fileA.id}`, {
            headers: { cookie: cookieB },
          }),
          { params: Promise.resolve({ id: fileA.id }) }
        )
      ).status
    ).toBe(403);
    expect(
      (
        await fileDownloadGet(
          new Request(`http://localhost:3000/api/files/${fileA.id}/download`, {
            headers: { cookie: cookieB },
          }),
          { params: Promise.resolve({ id: fileA.id }) }
        )
      ).status
    ).toBe(403);
    expect(
      (
        await filePreviewGet(
          new Request(`http://localhost:3000/api/files/${fileA.id}/preview`, {
            headers: { cookie: cookieB },
          }),
          { params: Promise.resolve({ id: fileA.id }) }
        )
      ).status
    ).toBe(403);
    expect(
      (
        await fileDelete(
          new Request(`http://localhost:3000/api/files/${fileA.id}`, {
            method: "DELETE",
            headers: { cookie: cookieB },
          }),
          { params: Promise.resolve({ id: fileA.id }) }
        )
      ).status
    ).toBe(403);

    // Несуществующий ID файла -> 404
    const missingId = "non-existent-file-id-123";
    expect(
      (
        await fileGet(
          new Request(`http://localhost:3000/api/files/${missingId}`, {
            headers: { cookie: cookieA },
          }),
          { params: Promise.resolve({ id: missingId }) }
        )
      ).status
    ).toBe(404);
    expect(
      (
        await fileDelete(
          new Request(`http://localhost:3000/api/files/${missingId}`, {
            method: "DELETE",
            headers: { cookie: cookieA },
          }),
          { params: Promise.resolve({ id: missingId }) }
        )
      ).status
    ).toBe(404);
  });

  it("middleware защищает приватные API (401) и страницы (/ -> /login) и перенаправляет авторизованных с /login", async () => {
    const unauthApi = await middleware(
      new NextRequest("http://localhost:3000/api/files")
    );
    expect(unauthApi.status).toBe(401);

    const unauthProfileApi = await middleware(
      new NextRequest("http://localhost:3000/api/profile")
    );
    expect(unauthProfileApi.status).toBe(401);

    const unauthRoot = await middleware(
      new NextRequest("http://localhost:3000/")
    );
    expect(unauthRoot.status).toBe(307);
    expect(unauthRoot.headers.get("location")).toBe(
      "http://localhost:3000/login"
    );

    const token = await createSessionToken("user-123");
    const authedLogin = await middleware(
      new NextRequest("http://localhost:3000/login", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
      })
    );
    expect(authedLogin.status).toBe(307);
    expect(authedLogin.headers.get("location")).toBe("http://localhost:3000/");

    const authedApi = await middleware(
      new NextRequest("http://localhost:3000/api/files", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
      })
    );
    expect(authedApi.status).toBe(200);
  });
});
