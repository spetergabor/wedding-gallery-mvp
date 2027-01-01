CREATE TABLE "FlowProject" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FlowProject_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FlowProject_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "FlowGoal" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "dueDate" DATE NOT NULL,
    "phase" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FlowGoal_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FlowGoal_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "FlowProject"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "FlowTask" (
    "id" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FlowTask_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FlowTask_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "FlowGoal"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "FlowProject_adminId_createdAt_idx" ON "FlowProject"("adminId", "createdAt");
CREATE INDEX "FlowGoal_projectId_dueDate_idx" ON "FlowGoal"("projectId", "dueDate");
CREATE INDEX "FlowTask_goalId_sortOrder_idx" ON "FlowTask"("goalId", "sortOrder");
