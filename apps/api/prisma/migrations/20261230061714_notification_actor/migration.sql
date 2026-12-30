-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "actorId" TEXT;

-- Preserve earlier notifications while linking actors that still exist.
UPDATE "Notification" AS n SET "actorId" = u.id
FROM "User" AS u WHERE n.data->>'actorId' = u.id;

-- CreateIndex
CREATE INDEX "Notification_actorId_idx" ON "Notification"("actorId");

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
