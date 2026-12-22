import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("UI Polish — Фавикон CredHub", () => {
  it("содержит лаконичный SVG-фавикон src/app/icon.svg для Next.js App Router", () => {
    const iconPath = path.resolve(__dirname, "../src/app/icon.svg");
    expect(fs.existsSync(iconPath)).toBe(true);
    const svg = fs.readFileSync(iconPath, "utf-8");
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
  });
});
