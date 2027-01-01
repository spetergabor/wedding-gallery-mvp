CREATE TABLE "FlowNote" (
    "id" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FlowNote_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FlowNote_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "FlowGoal"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "FlowPhoto" (
    "id" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "r2Key" TEXT NOT NULL,
    "thumbnailR2Key" TEXT NOT NULL,
    "encryptionKey" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FlowPhoto_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FlowPhoto_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "FlowGoal"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "FlowNote_goalId_createdAt_idx" ON "FlowNote"("goalId", "createdAt");
CREATE INDEX "FlowPhoto_goalId_createdAt_idx" ON "FlowPhoto"("goalId", "createdAt");
