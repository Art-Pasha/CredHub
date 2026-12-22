import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { MAX_FILE_SIZE_BYTES, getStorageProvider } from "@/lib/storage";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as profileGet, PATCH as profilePatch } from "@/app/api/profile/route";
import { POST as passwordPost } from "@/app/api/profile/password/route";
import {
  GET as avatarGet,
  POST as avatarPost,
} from "@/app/api/profile/avatar/route";
import { clearTestDatabase, extractSessionCookie } from "./helpers/test-db";

async function registerUser(name: string, email: string, password: string) {
  const res = await registerPost(
    new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    })
  );
  const data = await res.json();
  return {
    cookie: extractSessionCookie(res),
    user: data.user,
  };
}

describe("T4 — Профиль пользователя (SPEC F2)", () => {
  let tempStorageDir: string;
  let prevStorageDir: string | undefined;

  beforeEach(async () => {
    await clearTestDatabase();
    tempStorageDir = await fs.mkdtemp(
      path.join(os.tmpdir(), "credhub-profile-test-")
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

  it("закрывает все эндпоинты профиля от неавторизованных запросов (401)", async () => {
    expect(
      (await profileGet(new Request("http://localhost:3000/api/profile"))).status
    ).toBe(401);
    expect(
      (
        await profilePatch(
          new Request("http://localhost:3000/api/profile", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ name: "Test", email: "t@t.com" }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await passwordPost(
          new Request("http://localhost:3000/api/profile/password", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              currentPassword: "old",
              newPassword: "newPassword",
            }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (await avatarGet(new Request("http://localhost:3000/api/profile/avatar")))
        .status
    ).toBe(401);
  });

  it("обновляет имя и email и проверяет уникальность email (409 при конфликте)", async () => {
    const user1 = await registerUser("Иван", "ivan@example.com", "password123");
    await registerUser("Мария", "maria@example.com", "password123");

    const getRes = await profileGet(
      new Request("http://localhost:3000/api/profile", {
        headers: { cookie: user1.cookie },
      })
    );
    expect(getRes.status).toBe(200);
    expect((await getRes.json()).user.name).toBe("Иван");

    // Конфликт с email другого пользователя
    const conflictRes = await profilePatch(
      new Request("http://localhost:3000/api/profile", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          cookie: user1.cookie,
        },
        body: JSON.stringify({
          name: "Иван Обновлённый",
          email: "MARIA@example.com",
        }),
      })
    );
    expect(conflictRes.status).toBe(409);

    // Успешное обновление имени и email
    const okRes = await profilePatch(
      new Request("http://localhost:3000/api/profile", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          cookie: user1.cookie,
        },
        body: JSON.stringify({
          name: "Иван Сергеевич",
          email: "ivan.new@example.com",
        }),
      })
    );
    expect(okRes.status).toBe(200);
    const updated = (await okRes.json()).user;
    expect(updated.name).toBe("Иван Сергеевич");
    expect(updated.email).toBe("ivan.new@example.com");
  });

  it("меняет пароль с проверкой текущего: старый пароль перестаёт работать, новый работает", async () => {
    const { cookie } = await registerUser(
      "Дмитрий",
      "dmitry@example.com",
      "OldPassword1"
    );

    // Неверный текущий пароль -> 400
    const badCurrent = await passwordPost(
      new Request("http://localhost:3000/api/profile/password", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie,
        },
        body: JSON.stringify({
          currentPassword: "WrongCurrentPassword",
          newPassword: "NewPassword2",
        }),
      })
    );
    expect(badCurrent.status).toBe(400);

    // Верный текущий пароль -> 200
    const okChange = await passwordPost(
      new Request("http://localhost:3000/api/profile/password", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie,
        },
        body: JSON.stringify({
          currentPassword: "OldPassword1",
          newPassword: "NewPassword2",
        }),
      })
    );
    expect(okChange.status).toBe(200);

    // Вход со старым паролем -> 401
    const oldLogin = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "dmitry@example.com",
          password: "OldPassword1",
        }),
      })
    );
    expect(oldLogin.status).toBe(401);

    // Вход с новым паролем -> 200
    const newLogin = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "dmitry@example.com",
          password: "NewPassword2",
        }),
      })
    );
    expect(newLogin.status).toBe(200);
  });

  it("загружает и обновляет аватарку через StorageProvider, проверяет тип и лимит 5 МБ", async () => {
    const { cookie, user } = await registerUser(
      "Елена",
      "elena@example.com",
      "password123"
    );

    // Неподдерживаемый тип файла (PDF вместо изображения) -> 400
    const pdfForm = new FormData();
    pdfForm.append(
      "avatar",
      new File([Buffer.from("%PDF-1.4")], "doc.pdf", {
        type: "application/pdf",
      })
    );
    const badTypeRes = await avatarPost(
      new Request("http://localhost:3000/api/profile/avatar", {
        method: "POST",
        headers: { cookie },
        body: pdfForm,
      })
    );
    expect(badTypeRes.status).toBe(400);

    // Превышение лимита 5 МБ -> 413
    const oversizedForm = new FormData();
    oversizedForm.append(
      "avatar",
      new File([new Uint8Array(MAX_FILE_SIZE_BYTES + 1)], "huge.png", {
        type: "image/png",
      })
    );
    const tooLargeRes = await avatarPost(
      new Request("http://localhost:3000/api/profile/avatar", {
        method: "POST",
        headers: { cookie },
        body: oversizedForm,
      })
    );
    expect(tooLargeRes.status).toBe(413);

    // Корректная загрузка PNG-аватарки
    const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
    const validForm = new FormData();
    validForm.append(
      "avatar",
      new File([pngBytes], "me.png", { type: "image/png" })
    );
    const uploadRes = await avatarPost(
      new Request("http://localhost:3000/api/profile/avatar", {
        method: "POST",
        headers: { cookie },
        body: validForm,
      })
    );
    expect(uploadRes.status).toBe(200);
    const uploadData = await uploadRes.json();
    expect(uploadData.user.avatarUrl).toContain("/api/profile/avatar");

    const dbUserAfterFirst = await prisma.user.findUnique({
      where: { id: user.id },
    });
    const firstKey = dbUserAfterFirst?.avatarStorageKey ?? "";
    expect(firstKey).toBeTruthy();

    // Получение аватарки отдаёт исходные байты
    const getAvatarRes = await avatarGet(
      new Request("http://localhost:3000/api/profile/avatar", {
        headers: { cookie },
      })
    );
    expect(getAvatarRes.status).toBe(200);
    expect(getAvatarRes.headers.get("content-type")).toBe("image/png");
    const received = Buffer.from(await getAvatarRes.arrayBuffer());
    expect(Buffer.compare(received, pngBytes)).toBe(0);

    // Повторная загрузка заменяет аватарку и удаляет старую из хранилища
    const jpgBytes = Buffer.from([255, 216, 255, 224, 9, 8, 7]);
    const secondForm = new FormData();
    secondForm.append(
      "avatar",
      new File([jpgBytes], "me-new.jpg", { type: "image/jpeg" })
    );
    const secondRes = await avatarPost(
      new Request("http://localhost:3000/api/profile/avatar", {
        method: "POST",
        headers: { cookie },
        body: secondForm,
      })
    );
    expect(secondRes.status).toBe(200);

    const storage = getStorageProvider();
    expect(await storage.exists(firstKey)).toBe(false);
  });
});
