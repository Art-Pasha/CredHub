import { describe, expect, it, vi } from "vitest";
import { SupabaseStorageProvider } from "@/lib/storage";

describe("Fix — Поддержка новых ключей Supabase (sb_secret_...) и legacy JWT", () => {
  it("для ключа sb_secret_ отправляет только заголовок apikey без Authorization: Bearer", async () => {
    const seenHeaders: Headers[] = [];
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        seenHeaders.push(new Headers(init?.headers));
        return new Response(JSON.stringify({ Key: "ok" }), { status: 200 });
      }
    );

    const provider = new SupabaseStorageProvider({
      url: "https://demo.supabase.co",
      serviceRoleKey: "sb_secret_AbCdEf1234567890",
      bucket: "credhub-files",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await provider.save({
      buffer: Buffer.from("hello"),
      originalName: "diploma.doc",
      mimeType: "application/msword",
      folder: "files/u1",
    });

    expect(seenHeaders).toHaveLength(1);
    expect(seenHeaders[0].get("apikey")).toBe("sb_secret_AbCdEf1234567890");
    expect(seenHeaders[0].get("authorization")).toBeNull();
  });

  it("для legacy JWT service_role ключа (eyJ...) отправляет и apikey, и Authorization: Bearer", async () => {
    const seenHeaders: Headers[] = [];
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        seenHeaders.push(new Headers(init?.headers));
        return new Response(JSON.stringify({ Key: "ok" }), { status: 200 });
      }
    );

    const legacyJwt = "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig";
    const provider = new SupabaseStorageProvider({
      url: "https://demo.supabase.co",
      serviceRoleKey: legacyJwt,
      bucket: "credhub-files",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await provider.save({
      buffer: Buffer.from("hello"),
      originalName: "diploma.pdf",
      mimeType: "application/pdf",
      folder: "files/u1",
    });

    expect(seenHeaders).toHaveLength(1);
    expect(seenHeaders[0].get("apikey")).toBe(legacyJwt);
    expect(seenHeaders[0].get("authorization")).toBe(`Bearer ${legacyJwt}`);
  });
});
