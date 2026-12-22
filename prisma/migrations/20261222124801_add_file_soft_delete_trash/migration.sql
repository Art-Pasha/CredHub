-- AlterTable
ALTER TABLE "FileRecord" ADD COLUMN "deletedAt" DATETIME;

-- CreateIndex
CREATE INDEX "FileRecord_userId_deletedAt_idx" ON "FileRecord"("userId", "deletedAt");
