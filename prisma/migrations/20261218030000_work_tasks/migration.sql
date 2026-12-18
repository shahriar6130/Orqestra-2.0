-- CreateEnum
CREATE TYPE "WorkTaskState" AS ENUM ('PENDING_ACCEPT', 'ACTIVE', 'DECLINED', 'SUBMITTED', 'DONE', 'CANCELLED');

-- CreateTable
CREATE TABLE "WorkTask" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "assignerId" TEXT NOT NULL,
    "assigneeId" TEXT NOT NULL,
    "state" "WorkTaskState" NOT NULL DEFAULT 'PENDING_ACCEPT',
    "forced" BOOLEAN NOT NULL DEFAULT false,
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "dueOn" DATE,
    "respondedAt" TIMESTAMP(3),
    "declineReason" TEXT,
    "submittedAt" TIMESTAMP(3),
    "submissionNote" TEXT,
    "reviewNote" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkTask_assigneeId_state_idx" ON "WorkTask"("assigneeId", "state");

-- CreateIndex
CREATE INDEX "WorkTask_assignerId_state_idx" ON "WorkTask"("assignerId", "state");

-- CreateIndex
CREATE INDEX "WorkTask_state_dueOn_idx" ON "WorkTask"("state", "dueOn");

-- AddForeignKey
ALTER TABLE "WorkTask" ADD CONSTRAINT "WorkTask_assignerId_fkey" FOREIGN KEY ("assignerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkTask" ADD CONSTRAINT "WorkTask_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
