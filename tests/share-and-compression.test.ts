import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import {
  computeScaledDimensions,
  isCompressibleImageFile,
} from "@/lib/image-compression";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as filesPost } from "@/app/api/files/route";
import {
  DELETE as shareDelete,
  GET as shareListGet,
  POST as shareCreatePost,
} from "@/app/api/files/[id]/share/route";
import { GET as publicShareGet } from "@/app/api/share/[token]/route";
import { GET as publicShareDownloadGet } from "@/app/api/share/[token]/download/route";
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

async function uploadFile(cookie: string, name: string, bytes: Buffer) {
  const form = new FormData();
  form.append(
    "file",
    new File([bytes], name, { type: "application/pdf" })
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

describe("T16 — Временные публичные ссылки «Поділитися» и сжатие изображений (SPEC F14)", () => {
  let tempStorageDir: string;
  let prevStorageDir: string | undefined;

  beforeEach(async () => {
    await clearTestDatabase();
    tempStorageDir = await fs.mkdtemp(
      path.join(os.tmpdir(), "credhub-share-test-")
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

  it("корректно определяет сжимаемые изображения и рассчитывает пропорциональные размеры", () => {
    expect(isCompressibleImageFile({ type: "image/jpeg", name: "photo.jpg" })).toBe(true);
    expect(isCompressibleImageFile({ type: "image/png", name: "scan.png" })).toBe(true);
    expect(isCompressibleImageFile({ type: "application/pdf", name: "doc.pdf" })).toBe(false);
    expect(isCompressibleImageFile({ type: "image/gif", name: "anim.gif" })).toBe(false);

    expect(computeScaledDimensions(4000, 2000, 2000)).toEqual({
      width: 2000,
      height: 1000,
    });
    expect(computeScaledDimensions(1200, 800, 2000)).toEqual({
      width: 1200,
      height: 800,
    });
  });

  it("создаёт временную публичную ссылку, открывает документ без авторизации и блокирует после отзыва или истечения срока", async () => {
    const alice = await registerUser("Аліса", "alice-share@example.com");
    const bob = await registerUser("Боб", "bob-share@example.com");

    const pdfBytes = Buffer.from("%PDF-1.7 shared-diploma-content", "utf-8");
    const file = await uploadFile(alice.cookie, "Диплом_для_рекрутера.pdf", pdfBytes);

    // Чужой пользователь не может создать ссылку (403)
    expect(
      (
        await shareCreatePost(
          new Request(`http://localhost:3000/api/files/${file.id}/share`, {
            method: "POST",
            headers: { "content-type": "application/json", cookie: bob.cookie },
            body: JSON.stringify({ expiresInHours: 24 }),
          }),
          { params: Promise.resolve({ id: file.id }) }
        )
      ).status
    ).toBe(403);

    // Владелец создаёт ссылку на 24 часа
    const createRes = await shareCreatePost(
      new Request(`http://localhost:3000/api/files/${file.id}/share`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: alice.cookie },
        body: JSON.stringify({ expiresInHours: 24 }),
      }),
      { params: Promise.resolve({ id: file.id }) }
    );
    expect(createRes.status).toBe(201);
    const { link } = await createRes.json();
    expect(link.token).toBeTruthy();
    expect(link.url).toBe(`/share/${link.token}`);

    // Список активных ссылок у владельца
    const listRes = await shareListGet(
      new Request(`http://localhost:3000/api/files/${file.id}/share`, {
        headers: { cookie: alice.cookie },
      }),
      { params: Promise.resolve({ id: file.id }) }
    );
    expect((await listRes.json()).links).toHaveLength(1);

    // Публичный просмотр БЕЗ cookie авторизации -> 200
    const publicInfoRes = await publicShareGet(
      new Request(`http://localhost:3000/api/share/${link.token}`),
      { params: Promise.resolve({ token: link.token }) }
    );
    expect(publicInfoRes.status).toBe(200);
    const publicData = await publicInfoRes.json();
    expect(publicData.file.originalName).toBe("Диплом_для_рекрутера.pdf");
    expect(publicData.preview.kind).toBe("pdf");
    expect(publicData.preview.inlineUrl).toBe(
      `/api/share/${link.token}/download?inline=1`
    );

    // Публичное скачивание БЕЗ cookie авторизации отдаёт точные байты
    const publicDlRes = await publicShareDownloadGet(
      new Request(`http://localhost:3000/api/share/${link.token}/download`),
      { params: Promise.resolve({ token: link.token }) }
    );
    expect(publicDlRes.status).toBe(200);
    expect(
      Buffer.compare(Buffer.from(await publicDlRes.arrayBuffer()), pdfBytes)
    ).toBe(0);

    // Отзыв ссылки владельцем -> публичный доступ сразу возвращает 410
    const revokeRes = await shareDelete(
      new Request(
        `http://localhost:3000/api/files/${file.id}/share?linkId=${link.id}`,
        {
          method: "DELETE",
          headers: { cookie: alice.cookie },
        }
      ),
      { params: Promise.resolve({ id: file.id }) }
    );
    expect(revokeRes.status).toBe(200);

    const afterRevokeRes = await publicShareGet(
      new Request(`http://localhost:3000/api/share/${link.token}`),
      { params: Promise.resolve({ token: link.token }) }
    );
    expect(afterRevokeRes.status).toBe(410);

    // Истёкшая ссылка также возвращает 410
    const expiredLink = await prisma.shareLink.create({
      data: {
        token: "expired-token-test-123",
        fileId: file.id,
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    const expiredRes = await publicShareGet(
      new Request(`http://localhost:3000/api/share/${expiredLink.token}`),
      { params: Promise.resolve({ token: expiredLink.token }) }
    );
    expect(expiredRes.status).toBe(410);
  });
});
