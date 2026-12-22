import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { MAX_FILE_SIZE_BYTES, getStorageProvider } from "@/lib/storage";
import { detectFileCategory } from "@/lib/files";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { GET as filesGet, POST as filesPost } from "@/app/api/files/route";
import { DELETE as fileDelete } from "@/app/api/files/[id]/route";
import { GET as fileDownloadGet } from "@/app/api/files/[id]/download/route";
import { clearTestDatabase, extractSessionCookie } from "./helpers/test-db";

async function registerUser(name: string, email: string) {
  const res = await registerPost(
    new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, email, password: "Password123!" }),
    })
  );
  const data = await res.json();
  return { cookie: extractSessionCookie(res), user: data.user };
}

async function uploadTestFile(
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

describe("T5 — Серверное API для файлов (SPEC F1, F3, F4, F5, F6)", () => {
  let tempStorageDir: string;
  let prevStorageDir: string | undefined;

  beforeEach(async () => {
    await clearTestDatabase();
    tempStorageDir = await fs.mkdtemp(
      path.join(os.tmpdir(), "credhub-files-test-")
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

  it("автоматически определяет категории PDF, Word, Excel и Другие по расширению и MIME-типу", () => {
    expect(detectFileCategory("Диплом.pdf", "application/pdf")).toBe("PDF");
    expect(detectFileCategory("Резюме.DOCX", "application/octet-stream")).toBe("WORD");
    expect(detectFileCategory("Договор.doc", "application/msword")).toBe("WORD");
    expect(detectFileCategory("Ведомость.xlsx", "application/octet-stream")).toBe("EXCEL");
    expect(detectFileCategory("Таблица.xls", "application/vnd.ms-excel")).toBe("EXCEL");
    expect(detectFileCategory("Скан.png", "image/png")).toBe("OTHER");
    expect(detectFileCategory("Заметка.txt", "text/plain")).toBe("OTHER");
    expect(detectFileCategory("без-расширения", "application/pdf")).toBe("PDF");
  });

  it("загружает файлы ≤ 5 МБ, отклоняет файлы > 5 МБ (413) и закрывает API от неавторизованных (401)", async () => {
    expect(
      (await filesGet(new Request("http://localhost:3000/api/files"))).status
    ).toBe(401);

    const { cookie } = await registerUser("Иван", "ivan@example.com");

    // Файл > 5 МБ -> 413
    const hugeRes = await uploadTestFile(
      cookie,
      "too-big.pdf",
      new Uint8Array(MAX_FILE_SIZE_BYTES + 1),
      "application/pdf"
    );
    expect(hugeRes.status).toBe(413);
    const hugeData = await hugeRes.json();
    expect(hugeData.error).toContain("5 МБ");

    // Файл ровно 5 МБ -> 201
    const exactLimitRes = await uploadTestFile(
      cookie,
      "exact-5mb.pdf",
      new Uint8Array(MAX_FILE_SIZE_BYTES),
      "application/pdf"
    );
    expect(exactLimitRes.status).toBe(201);
    const exactData = await exactLimitRes.json();
    expect(exactData.file.category).toBe("PDF");
    expect(exactData.file.size).toBe(MAX_FILE_SIZE_BYTES);
    expect(exactData.file.storageKey).toBeUndefined();
  });

  it("фильтрует файлы по категориям, выполняет регистронезависимый поиск (включая кириллицу) и возвращает счётчики", async () => {
    const { cookie } = await registerUser("Ольга", "olga@example.com");

    await uploadTestFile(
      cookie,
      "Диплом Бакалавра.pdf",
      Buffer.from("pdf-data"),
      "application/pdf"
    );
    await uploadTestFile(
      cookie,
      "Сертификат React.docx",
      Buffer.from("docx-data"),
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
    await uploadTestFile(
      cookie,
      "Оценки_2026.xlsx",
      Buffer.from("xlsx-data"),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    await uploadTestFile(
      cookie,
      "Скан_Диплома.png",
      Buffer.from("png-data"),
      "image/png"
    );

    // Все файлы + счётчики
    const allRes = await filesGet(
      new Request("http://localhost:3000/api/files", {
        headers: { cookie },
      })
    );
    expect(allRes.status).toBe(200);
    const allData = await allRes.json();
    expect(allData.files).toHaveLength(4);
    expect(allData.counts).toEqual({
      ALL: 4,
      PDF: 1,
      WORD: 1,
      EXCEL: 1,
      OTHER: 1,
    });

    // Фильтр по категории WORD
    const wordRes = await filesGet(
      new Request("http://localhost:3000/api/files?category=WORD", {
        headers: { cookie },
      })
    );
    const wordData = await wordRes.json();
    expect(wordData.files).toHaveLength(1);
    expect(wordData.files[0].originalName).toBe("Сертификат React.docx");

    // Регистронезависимый поиск на кириллице по всем категориям
    const searchAllRes = await filesGet(
      new Request(
        `http://localhost:3000/api/files?q=${encodeURIComponent("диплом")}`,
        { headers: { cookie } }
      )
    );
    const searchAllData = await searchAllRes.json();
    expect(searchAllData.files).toHaveLength(2);

    // Совместный поиск + категория PDF
    const combinedRes = await filesGet(
      new Request(
        `http://localhost:3000/api/files?category=PDF&q=${encodeURIComponent("ДИПЛОМ")}`,
        { headers: { cookie } }
      )
    );
    const combinedData = await combinedRes.json();
    expect(combinedData.files).toHaveLength(1);
    expect(combinedData.files[0].originalName).toBe("Диплом Бакалавра.pdf");
  });

  it("скачивает оригинал без повреждений, удаляет файл из БД и хранилища, и запрещает доступ к чужим файлам", async () => {
    const alice = await registerUser("Алиса", "alice@example.com");
    const bob = await registerUser("Боб", "bob@example.com");

    const originalBytes = Buffer.from([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a, 0xde, 0xad, 0xbe,
      0xef,
    ]);
    const uploadRes = await uploadTestFile(
      alice.cookie,
      "Диплом Алисы.pdf",
      originalBytes,
      "application/pdf"
    );
    expect(uploadRes.status).toBe(201);
    const { file } = await uploadRes.json();

    const dbBefore = await prisma.fileRecord.findUnique({
      where: { id: file.id },
    });
    expect(dbBefore).not.toBeNull();
    const storageKey = dbBefore!.storageKey;

    // Боб не видит файлы Алисы в своём списке
    const bobList = await filesGet(
      new Request("http://localhost:3000/api/files", {
        headers: { cookie: bob.cookie },
      })
    );
    expect((await bobList.json()).files).toHaveLength(0);

    // Боб не может скачать файл Алисы (403)
    const bobDownload = await fileDownloadGet(
      new Request(`http://localhost:3000/api/files/${file.id}/download`, {
        headers: { cookie: bob.cookie },
      }),
      { params: Promise.resolve({ id: file.id }) }
    );
    expect(bobDownload.status).toBe(403);

    // Боб не может удалить файл Алисы (403)
    const bobDelete = await fileDelete(
      new Request(`http://localhost:3000/api/files/${file.id}`, {
        method: "DELETE",
        headers: { cookie: bob.cookie },
      }),
      { params: Promise.resolve({ id: file.id }) }
    );
    expect(bobDelete.status).toBe(403);

    // Алиса скачивает свой оригинал без искажений
    const aliceDownload = await fileDownloadGet(
      new Request(`http://localhost:3000/api/files/${file.id}/download`, {
        headers: { cookie: alice.cookie },
      }),
      { params: Promise.resolve({ id: file.id }) }
    );
    expect(aliceDownload.status).toBe(200);
    expect(aliceDownload.headers.get("content-type")).toBe("application/pdf");
    expect(aliceDownload.headers.get("content-disposition")).toContain(
      "attachment"
    );
    const downloadedBytes = Buffer.from(await aliceDownload.arrayBuffer());
    expect(Buffer.compare(downloadedBytes, originalBytes)).toBe(0);

    // Алиса удаляет файл -> очищается и БД, и физическое хранилище
    const aliceDelete = await fileDelete(
      new Request(`http://localhost:3000/api/files/${file.id}`, {
        method: "DELETE",
        headers: { cookie: alice.cookie },
      }),
      { params: Promise.resolve({ id: file.id }) }
    );
    expect(aliceDelete.status).toBe(200);

    expect(
      await prisma.fileRecord.findUnique({ where: { id: file.id } })
    ).toBeNull();
    expect(await getStorageProvider().exists(storageKey)).toBe(false);
  });
});
