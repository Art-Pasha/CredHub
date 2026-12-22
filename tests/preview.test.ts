import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as filesPost } from "@/app/api/files/route";
import { GET as previewGet } from "@/app/api/files/[id]/preview/route";
import { clearTestDatabase, extractSessionCookie } from "./helpers/test-db";

// Минимальный генератор валидного ZIP (метод STORE) для создания настоящего .docx в тесте
function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createStoredZip(entries: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf-8");
    const dataBuf = Buffer.from(entry.content, "utf-8");
    const checksum = crc32(dataBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function createSampleDocxBuffer(paragraphText: string): Buffer {
  return createStoredZip([
    {
      name: "[Content_Types].xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
    },
    {
      name: "_rels/.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
    },
    {
      name: "word/document.xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>${paragraphText}</w:t></w:r></w:p>
  </w:body>
</w:document>`,
    },
  ]);
}

function createSampleXlsxBuffer(): Buffer {
  const wb = XLSX.utils.book_new();
  const sheet1 = XLSX.utils.aoa_to_sheet([
    ["Курс", "Год", "Оценка"],
    ["TypeScript Pro", "2026", "Отлично"],
  ]);
  const sheet2 = XLSX.utils.aoa_to_sheet([
    ["Сертификат", "Статус"],
    ["Next.js", "Активен"],
  ]);
  XLSX.utils.book_append_sheet(wb, sheet1, "Дипломы");
  XLSX.utils.book_append_sheet(wb, sheet2, "Курсы");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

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
  content: Buffer,
  mimeType: string
) {
  const form = new FormData();
  form.append("file", new File([content], name, { type: mimeType }));
  const res = await filesPost(
    new Request("http://localhost:3000/api/files", {
      method: "POST",
      headers: { cookie },
      body: form,
    })
  );
  return (await res.json()).file;
}

describe("T6 — Предпросмотр всех форматов (SPEC F5)", () => {
  let tempStorageDir: string;
  let prevStorageDir: string | undefined;

  beforeEach(async () => {
    await clearTestDatabase();
    tempStorageDir = await fs.mkdtemp(
      path.join(os.tmpdir(), "credhub-preview-test-")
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

  it("подготавливает предпросмотр PDF и изображений через inline-URL и защищает чужие файлы (401/403)", async () => {
    const alice = await registerUser("Алиса", "alice@example.com");
    const bob = await registerUser("Боб", "bob@example.com");

    const pdfFile = await uploadFile(
      alice.cookie,
      "Диплом.pdf",
      Buffer.from("%PDF-1.4 sample"),
      "application/pdf"
    );
    const pngFile = await uploadFile(
      alice.cookie,
      "Скан.png",
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      "image/png"
    );

    // Без авторизации -> 401
    const unauthRes = await previewGet(
      new Request(`http://localhost:3000/api/files/${pdfFile.id}/preview`),
      { params: Promise.resolve({ id: pdfFile.id }) }
    );
    expect(unauthRes.status).toBe(401);

    // Чужой пользователь -> 403
    const forbiddenRes = await previewGet(
      new Request(`http://localhost:3000/api/files/${pdfFile.id}/preview`, {
        headers: { cookie: bob.cookie },
      }),
      { params: Promise.resolve({ id: pdfFile.id }) }
    );
    expect(forbiddenRes.status).toBe(403);

    // PDF -> kind: "pdf"
    const pdfRes = await previewGet(
      new Request(`http://localhost:3000/api/files/${pdfFile.id}/preview`, {
        headers: { cookie: alice.cookie },
      }),
      { params: Promise.resolve({ id: pdfFile.id }) }
    );
    expect(pdfRes.status).toBe(200);
    const pdfData = await pdfRes.json();
    expect(pdfData.preview.kind).toBe("pdf");
    expect(pdfData.preview.inlineUrl).toBe(
      `/api/files/${pdfFile.id}/download?inline=1`
    );

    // PNG -> kind: "image"
    const pngRes = await previewGet(
      new Request(`http://localhost:3000/api/files/${pngFile.id}/preview`, {
        headers: { cookie: alice.cookie },
      }),
      { params: Promise.resolve({ id: pngFile.id }) }
    );
    expect(pngRes.status).toBe(200);
    const pngData = await pngRes.json();
    expect(pngData.preview.kind).toBe("image");
    expect(pngData.preview.inlineUrl).toBe(
      `/api/files/${pngFile.id}/download?inline=1`
    );
  });

  it("конвертирует Word (.docx) через mammoth и парсит листы Excel (.xlsx) через xlsx", async () => {
    const { cookie } = await registerUser("Иван", "ivan@example.com");

    const docxFile = await uploadFile(
      cookie,
      "Сертификат.docx",
      createSampleDocxBuffer("Диплом с отличием 2026"),
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );

    const xlsxFile = await uploadFile(
      cookie,
      "Ведомость.xlsx",
      createSampleXlsxBuffer(),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    const docxRes = await previewGet(
      new Request(`http://localhost:3000/api/files/${docxFile.id}/preview`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: docxFile.id }) }
    );
    expect(docxRes.status).toBe(200);
    const docxData = await docxRes.json();
    expect(docxData.preview.kind).toBe("docx");
    expect(docxData.preview.html).toContain("Диплом с отличием 2026");

    const xlsxRes = await previewGet(
      new Request(`http://localhost:3000/api/files/${xlsxFile.id}/preview`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: xlsxFile.id }) }
    );
    expect(xlsxRes.status).toBe(200);
    const xlsxData = await xlsxRes.json();
    expect(xlsxData.preview.kind).toBe("xlsx");
    expect(xlsxData.preview.sheets).toHaveLength(2);
    expect(xlsxData.preview.sheets[0].name).toBe("Дипломы");
    expect(xlsxData.preview.sheets[0].rows[1]).toEqual([
      "TypeScript Pro",
      "2026",
      "Отлично",
    ]);
    expect(xlsxData.preview.sheets[1].name).toBe("Курсы");
  });

  it("отображает текстовые форматы как текст и возвращает заглушку для неподдерживаемых бинарных файлов", async () => {
    const { cookie } = await registerUser("Мария", "maria@example.com");

    const txtFile = await uploadFile(
      cookie,
      "Заметка.txt",
      Buffer.from("Список достижений:\n1. Диплом бакалавра", "utf-8"),
      "text/plain"
    );

    const binFile = await uploadFile(
      cookie,
      "archive.bin",
      Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe]),
      "application/octet-stream"
    );

    const txtRes = await previewGet(
      new Request(`http://localhost:3000/api/files/${txtFile.id}/preview`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: txtFile.id }) }
    );
    expect(txtRes.status).toBe(200);
    const txtData = await txtRes.json();
    expect(txtData.preview.kind).toBe("text");
    expect(txtData.preview.text).toContain("Список достижений:");

    const binRes = await previewGet(
      new Request(`http://localhost:3000/api/files/${binFile.id}/preview`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: binFile.id }) }
    );
    expect(binRes.status).toBe(200);
    const binData = await binRes.json();
    expect(binData.preview.kind).toBe("unsupported");
    expect(binData.preview.reason).toBeTruthy();
  });
});
