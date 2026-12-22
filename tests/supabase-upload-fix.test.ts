import { describe, expect, it, vi } from "vitest";
import { SupabaseStorageProvider } from "@/lib/storage";

describe("Fix — Supabase Storage signed upload (Fastify empty JSON body)", () => {
  it("отправляет непустое JSON-тело '{}' при POST на /object/upload/sign (требование Fastify в Supabase)", async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        const contentType = headers.get("content-type") || "";
        // Реальное поведение Fastify в Supabase storage-api:
        // Content-Type: application/json с пустым body возвращает 400 FST_ERR_CTP_EMPTY_JSON_BODY
        if (
          contentType.includes("application/json") &&
          (!init?.body || String(init.body).trim() === "")
        ) {
          return new Response(
            JSON.stringify({
              statusCode: "400",
              error: "Bad Request",
              message:
                "Body cannot be empty when content-type is set to 'application/json'",
            }),
            { status: 400, headers: { "content-type": "application/json" } }
          );
        }

        return new Response(
          JSON.stringify({
            url: "/object/upload/sign/credhub-files/files/u1/test.doc?token=tok123",
            token: "tok123",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
    );

    const provider = new SupabaseStorageProvider({
      url: "https://demo.supabase.co",
      serviceRoleKey: "test-service-key",
      bucket: "credhub-files",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const signed = await provider.createSignedUploadUrl({
      originalName: "Відоміст__ДР_МАГ Панов.doc",
      folder: "files/u1",
    });

    expect(signed.uploadUrl).toContain("/storage/v1/object/upload/sign/");
    expect(signed.storageKey.endsWith(".doc")).toBe(true);
  });

  it("включает текст ответа Supabase в сообщение ошибки при сбое (например, Bucket not found)", async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({ statusCode: "404", message: "Bucket not found" }),
        { status: 404, headers: { "content-type": "application/json" } }
      );
    });

    const provider = new SupabaseStorageProvider({
      url: "https://demo.supabase.co",
      serviceRoleKey: "test-service-key",
      bucket: "wrong-bucket",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await expect(
      provider.createSignedUploadUrl({
        originalName: "doc.pdf",
        folder: "files/u1",
      })
    ).rejects.toThrow(/Bucket not found/i);
  });
});
