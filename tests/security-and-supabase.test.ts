import { afterEach, describe, expect, it, vi } from "vitest";
import { validateSessionSecret } from "@/lib/session";
import { isSafeInlineMimeType } from "@/lib/files";
import { sanitizePreviewHtml } from "@/lib/preview";
import { createRateLimiter } from "@/lib/rate-limit";
import { SupabaseStorageProvider, getStorageProvider } from "@/lib/storage";

describe("T17 — Безопасность сайта и интеграция Supabase Storage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("требует надёжный SESSION_SECRET (≥ 32 символов) в production и запрещает fallback", () => {
    expect(() => validateSessionSecret(undefined, "production")).toThrow();
    expect(() => validateSessionSecret("short-secret", "production")).toThrow();
    expect(() =>
      validateSessionSecret(
        "replace-with-random-32-char-secret-value-placeholder",
        "production"
      )
    ).toThrow();

    const validSecret = "a9f8d7c6b5e4a3d2c1b0f9e8d7c6b5a4f3e2d1c0";
    expect(validateSessionSecret(validSecret, "production")).toBe(validSecret);
    expect(validateSessionSecret(undefined, "development")).toBeTruthy();
  });

  it("блокирует небезопасные MIME-типы (SVG, HTML) для inline-отдачи и очищает опасный HTML в .docx", () => {
    expect(isSafeInlineMimeType("application/pdf")).toBe(true);
    expect(isSafeInlineMimeType("image/png")).toBe(true);
    expect(isSafeInlineMimeType("image/jpeg")).toBe(true);
    expect(isSafeInlineMimeType("image/svg+xml")).toBe(false);
    expect(isSafeInlineMimeType("text/html")).toBe(false);
    expect(isSafeInlineMimeType("application/xhtml+xml")).toBe(false);

    const maliciousHtml =
      '<p onclick="alert(1)">Диплом</p><script>steal()</script><svg onload="alert(2)"></svg><a href="javascript:alert(3)">link</a><img src="x" onerror="alert(4)" />';
    const cleaned = sanitizePreviewHtml(maliciousHtml);

    expect(cleaned).toContain("Диплом");
    expect(cleaned).not.toContain("<script");
    expect(cleaned).not.toContain("<svg");
    expect(cleaned).not.toContain("onclick");
    expect(cleaned).not.toContain("onerror");
    expect(cleaned).not.toContain("javascript:");
  });

  it("ограничивает частоту запросов (rate limiter) при превышении лимита попыток", () => {
    const limiter = createRateLimiter({ maxAttempts: 3, windowMs: 60_000 });
    const now = 1_700_000_000_000;

    expect(limiter.check("ip-1", now).allowed).toBe(true);
    expect(limiter.check("ip-1", now + 1000).allowed).toBe(true);
    expect(limiter.check("ip-1", now + 2000).allowed).toBe(true);

    const blocked = limiter.check("ip-1", now + 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Другой IP не блокируется
    expect(limiter.check("ip-2", now + 3000).allowed).toBe(true);
    // После истечения окна снова разрешено
    expect(limiter.check("ip-1", now + 61_000).allowed).toBe(true);
  });

  it("SupabaseStorageProvider выполняет save, read, exists, delete и createSignedUploadUrl через REST API", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method || "GET").toUpperCase();

      if (url.includes("/object/upload/sign/") && method === "POST") {
        return new Response(
          JSON.stringify({
            url: "/object/upload/sign/credhub-files/files/u1/abc.pdf?token=signed-tok",
            token: "signed-tok",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.includes("/storage/v1/object/credhub-files/") && method === "POST") {
        return new Response(JSON.stringify({ Key: "ok" }), { status: 200 });
      }
      if (url.includes("/storage/v1/object/credhub-files/") && method === "GET") {
        return new Response(Buffer.from("cloud-file-bytes"), { status: 200 });
      }
      if (url.includes("/storage/v1/object/credhub-files/") && method === "HEAD") {
        return new Response(null, { status: 200 });
      }
      if (url.endsWith("/storage/v1/object/credhub-files") && method === "DELETE") {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response("Not found", { status: 404 });
    });

    const provider = new SupabaseStorageProvider({
      url: "https://demo.supabase.co",
      serviceRoleKey: "secret-service-role-key",
      bucket: "credhub-files",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const saved = await provider.save({
      buffer: Buffer.from("cloud-file-bytes"),
      originalName: "diploma.pdf",
      mimeType: "application/pdf",
      folder: "files/u1",
    });
    expect(saved.storageKey.startsWith("files/u1/")).toBe(true);
    expect(saved.storageKey.endsWith(".pdf")).toBe(true);

    const bytes = await provider.read(saved.storageKey);
    expect(bytes.toString("utf-8")).toBe("cloud-file-bytes");

    expect(await provider.exists(saved.storageKey)).toBe(true);

    await provider.delete(saved.storageKey);

    const signed = await provider.createSignedUploadUrl({
      originalName: "big.pdf",
      folder: "files/u1",
    });
    expect(signed.uploadUrl).toContain(
      "https://demo.supabase.co/storage/v1/object/upload/sign/"
    );
    expect(signed.storageKey.startsWith("files/u1/")).toBe(true);

    // Проверка фабрики getStorageProvider при заданных env Supabase
    const prevUrl = process.env.SUPABASE_URL;
    const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.SUPABASE_URL = "https://demo.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "secret-service-role-key";
    try {
      expect(getStorageProvider()).toBeInstanceOf(SupabaseStorageProvider);
    } finally {
      if (prevUrl === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = prevUrl;
      if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    }
  });
});
