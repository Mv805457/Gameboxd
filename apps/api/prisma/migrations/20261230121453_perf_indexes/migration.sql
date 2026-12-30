-- CreateIndex
CREATE INDEX "ActivityEvent_userId_visibility_createdAt_id_idx" ON "ActivityEvent"("userId", "visibility", "createdAt", "id");

-- CreateIndex
CREATE INDEX "LibraryEntry_userId_updatedAt_idx" ON "LibraryEntry"("userId", "updatedAt");
