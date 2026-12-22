-- AlterTable
ALTER TABLE "FileRecord" ADD COLUMN "expiresAt" DATETIME;

-- CreateIndex
CREATE INDEX "FileRecord_userId_expiresAt_idx" ON "FileRecord"("userId", "expiresAt");
