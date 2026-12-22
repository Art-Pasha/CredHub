import { describe, expect, it } from "vitest";
import nextConfig from "../next.config.mjs";

describe("Responsive & Asset Audit Fixes — /favicon.ico rewrite", () => {
  it("перенаправляет прямой запрос /favicon.ico на /icon.svg без 404", async () => {
    expect(typeof nextConfig.rewrites).toBe("function");
    const rewrites = await nextConfig.rewrites!();
    const list = Array.isArray(rewrites) ? rewrites : [];
    expect(list).toContainEqual({
      source: "/favicon.ico",
      destination: "/icon.svg",
    });
  });
});
