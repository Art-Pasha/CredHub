-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_FileRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "originalName" TEXT NOT NULL,
    "nameLower" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "description" TEXT,
    "tags" TEXT NOT NULL DEFAULT '',
    "isFavorite" BOOLEAN NOT NULL DEFAULT false,
    "userId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FileRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_FileRecord" ("category", "createdAt", "id", "mimeType", "nameLower", "originalName", "size", "storageKey", "userId") SELECT "category", "createdAt", "id", "mimeType", "nameLower", "originalName", "size", "storageKey", "userId" FROM "FileRecord";
DROP TABLE "FileRecord";
ALTER TABLE "new_FileRecord" RENAME TO "FileRecord";
CREATE UNIQUE INDEX "FileRecord_storageKey_key" ON "FileRecord"("storageKey");
CREATE INDEX "FileRecord_userId_category_idx" ON "FileRecord"("userId", "category");
CREATE INDEX "FileRecord_userId_nameLower_idx" ON "FileRecord"("userId", "nameLower");
CREATE INDEX "FileRecord_userId_isFavorite_idx" ON "FileRecord"("userId", "isFavorite");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
