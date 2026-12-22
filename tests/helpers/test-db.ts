import { execSync } from "node:child_process";
import path from "node:path";
import { prisma } from "@/lib/prisma";

let migrated = false;

export function ensureTestDatabaseReady() {
  if (migrated) return;

  const projectRoot = path.resolve(__dirname, "../..");
  const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";

  execSync(`${npxCmd} prisma migrate deploy`, {
    cwd: projectRoot,
    env: {
      ...process.env,
      DATABASE_URL: "file:./test.db",
    },
    stdio: "pipe",
  });

  migrated = true;
}

export async function clearTestDatabase() {
  ensureTestDatabaseReady();
  await prisma.fileRecord.deleteMany();
  await prisma.user.deleteMany();
}

export function extractSessionCookie(response: Response): string {
  const setCookie = response.headers.get("set-cookie") ?? "";
  const match = setCookie.match(/credhub_session=[^;]+/);
  return match ? match[0] : "";
}
