-- AlterTable
ALTER TABLE "ActivityEvent" ADD COLUMN     "entryId" TEXT,
ADD COLUMN     "reviewId" TEXT;

-- CreateIndex
CREATE INDEX "ActivityEvent_entryId_idx" ON "ActivityEvent"("entryId");

-- CreateIndex
CREATE UNIQUE INDEX "ActivityEvent_reviewId_kind_key" ON "ActivityEvent"("reviewId", "kind");

-- AddForeignKey
ALTER TABLE "ActivityEvent" ADD CONSTRAINT "ActivityEvent_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "LibraryEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityEvent" ADD CONSTRAINT "ActivityEvent_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE CASCADE ON UPDATE CASCADE;
