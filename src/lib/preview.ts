import path from "node:path";
import mammoth from "mammoth";
import * as XLSX from "xlsx";

export interface ExcelSheetPreview {
  name: string;
  rows: string[][];
}

export type FilePreviewPayload =
  | { kind: "pdf"; inlineUrl: string }
  | { kind: "image"; inlineUrl: string }
  | { kind: "docx"; html: string }
  | { kind: "xlsx"; sheets: ExcelSheetPreview[] }
  | { kind: "text"; text: string; truncated: boolean }
  | { kind: "unsupported"; reason: string };

const IMAGE_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".bmp",
  ".avif",
  ".svg",
]);

const TEXT_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".xml",
  ".log",
  ".yaml",
  ".yml",
  ".ini",
  ".conf",
  ".env",
  ".html",
  ".css",
  ".js",
  ".ts",
]);

const MAX_TEXT_PREVIEW_BYTES = 200 * 1024;
const MAX_EXCEL_ROWS_PER_SHEET = 500;

const ALLOWED_HTML_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "sub",
  "sup",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "blockquote",
  "pre",
  "code",
  "span",
  "div",
  "a",
  "img",
  "hr",
]);

function isSafeHref(url: string): boolean {
  const cleaned = url.trim().toLowerCase();
  return (
    cleaned.startsWith("https://") ||
    cleaned.startsWith("http://") ||
    cleaned.startsWith("mailto:") ||
    cleaned.startsWith("#")
  );
}

function isSafeImgSrc(url: string): boolean {
  const cleaned = url.trim().toLowerCase();
  return (
    cleaned.startsWith("data:image/png;base64,") ||
    cleaned.startsWith("data:image/jpeg;base64,") ||
    cleaned.startsWith("data:image/webp;base64,") ||
    cleaned.startsWith("data:image/gif;base64,")
  );
}

export function sanitizePreviewHtml(rawHtml: string): string {
  // 1. Полностью удаляем опасные блочные теги вместе с их содержимым
  const withoutDangerousBlocks = rawHtml.replace(
    /<(script|style|iframe|object|embed|svg|math|form|textarea)[^>]*>[\s\S]*?<\/\1>/gi,
    ""
  );

  // 2. Белый список тегов и безопасных атрибутов
  return withoutDangerousBlocks.replace(
    /<(\/?)([a-zA-Z0-9-]+)([^>]*)>/g,
    (_match, closingSlash: string, rawTag: string, rawAttrs: string) => {
      const tag = rawTag.toLowerCase();
      if (!ALLOWED_HTML_TAGS.has(tag)) {
        return "";
      }
      if (closingSlash) {
        return `</${tag}>`;
      }

      if (tag === "a") {
        const hrefMatch = rawAttrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
        const href = hrefMatch ? hrefMatch[1] ?? hrefMatch[2] ?? "" : "";
        if (href && isSafeHref(href)) {
          return `<a href="${href.replace(/"/g, "&quot;")}" target="_blank" rel="noopener noreferrer">`;
        }
        return "<a>";
      }

      if (tag === "img") {
        const srcMatch = rawAttrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
        const altMatch = rawAttrs.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
        const src = srcMatch ? srcMatch[1] ?? srcMatch[2] ?? "" : "";
        const alt = altMatch ? (altMatch[1] ?? altMatch[2] ?? "").replace(/"/g, "&quot;") : "";
        if (src && isSafeImgSrc(src)) {
          return `<img src="${src}" alt="${alt}" />`;
        }
        return "";
      }

      if (tag === "td" || tag === "th") {
        const attrs: string[] = [];
        const colspanMatch = rawAttrs.match(/\bcolspan\s*=\s*"?(\d+)"?/i);
        const rowspanMatch = rawAttrs.match(/\browspan\s*=\s*"?(\d+)"?/i);
        if (colspanMatch) attrs.push(`colspan="${colspanMatch[1]}"`);
        if (rowspanMatch) attrs.push(`rowspan="${rowspanMatch[1]}"`);
        return attrs.length > 0 ? `<${tag} ${attrs.join(" ")}>` : `<${tag}>`;
      }

      if (tag === "br" || tag === "hr") {
        return `<${tag} />`;
      }

      return `<${tag}>`;
    }
  );
}

export function detectPreviewStrategy(
  originalName: string,
  mimeType: string
): "pdf" | "image" | "docx" | "xlsx" | "text" | "unsupported" {
  const ext = path.extname(originalName || "").toLowerCase();
  const mime = (mimeType || "").split(";")[0].trim().toLowerCase();

  if (ext === ".pdf" || mime === "application/pdf") {
    return "pdf";
  }

  if (IMAGE_EXTENSIONS.has(ext) || mime.startsWith("image/")) {
    return "image";
  }

  if (
    ext === ".docx" ||
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "docx";
  }

  if (
    ext === ".xlsx" ||
    ext === ".xls" ||
    mime ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    mime === "application/vnd.ms-excel"
  ) {
    return "xlsx";
  }

  if (
    TEXT_EXTENSIONS.has(ext) ||
    mime.startsWith("text/") ||
    mime === "application/json" ||
    mime === "application/xml"
  ) {
    return "text";
  }

  return "unsupported";
}

export async function buildFilePreview(input: {
  id: string;
  originalName: string;
  mimeType: string;
  buffer?: Buffer;
  inlineUrlOverride?: string;
}): Promise<FilePreviewPayload> {
  const strategy = detectPreviewStrategy(input.originalName, input.mimeType);
  const inlineUrl =
    input.inlineUrlOverride ?? `/api/files/${input.id}/download?inline=1`;

  if (strategy === "pdf") {
    return { kind: "pdf", inlineUrl };
  }

  if (strategy === "image") {
    return { kind: "image", inlineUrl };
  }

  if (strategy === "unsupported") {
    const ext = path.extname(input.originalName || "").toLowerCase();
    const reason =
      ext === ".doc"
        ? "Предпросмотр устаревшего бинарного формата .doc недоступен в браузере. Скачайте оригинал файла, чтобы открыть его на устройстве."
        : "Предпросмотр этого бинарного формата не поддерживается в браузере. Вы можете скачать оригинальный файл.";
    return { kind: "unsupported", reason };
  }

  const buffer = input.buffer;
  if (!buffer) {
    return {
      kind: "unsupported",
      reason: "Не удалось загрузить содержимое файла для предпросмотра.",
    };
  }

  if (strategy === "docx") {
    try {
      const result = await mammoth.convertToHtml({ buffer });
      return {
        kind: "docx",
        html: sanitizePreviewHtml(result.value || ""),
      };
    } catch {
      return {
        kind: "unsupported",
        reason:
          "Не удалось разобрать содержимое документа Word (.docx). Вы можете скачать оригинал файла.",
      };
    }
  }

  if (strategy === "xlsx") {
    try {
      const workbook = XLSX.read(buffer, { type: "buffer" });
      const sheets: ExcelSheetPreview[] = workbook.SheetNames.map((name) => {
        const sheet = workbook.Sheets[name];
        const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          defval: "",
        });
        const rows = rawRows
          .slice(0, MAX_EXCEL_ROWS_PER_SHEET)
          .map((row) =>
            Array.isArray(row)
              ? row.map((cell) =>
                  cell === null || cell === undefined ? "" : String(cell)
                )
              : []
          );
        return { name, rows };
      });
      return { kind: "xlsx", sheets };
    } catch {
      return {
        kind: "unsupported",
        reason:
          "Не удалось разобрать таблицу Excel. Вы можете скачать оригинал файла.",
      };
    }
  }

  // Текстовые форматы
  const truncated = buffer.byteLength > MAX_TEXT_PREVIEW_BYTES;
  const slice = truncated ? buffer.subarray(0, MAX_TEXT_PREVIEW_BYTES) : buffer;
  return {
    kind: "text",
    text: slice.toString("utf-8"),
    truncated,
  };
}
