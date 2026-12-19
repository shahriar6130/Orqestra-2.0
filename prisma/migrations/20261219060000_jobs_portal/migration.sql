-- CreateEnum
CREATE TYPE "AiInterviewState" AS ENUM ('INVITED', 'IN_PROGRESS', 'COMPLETED');

-- AlterTable
ALTER TABLE "Candidate" ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "passwordHash" TEXT;

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "aiInterview" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "aiInterviewQuestions" INTEGER NOT NULL DEFAULT 5;

-- AlterTable
ALTER TABLE "LoginToken" ADD COLUMN     "candidateId" TEXT;

-- CreateTable
CREATE TABLE "CandidateSession" (
    "tokenHash" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidateSession_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "AiInterview" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "state" "AiInterviewState" NOT NULL DEFAULT 'INVITED',
    "questionCount" INTEGER NOT NULL DEFAULT 5,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "assessment" JSONB,
    "model" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiInterview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiInterviewTurn" (
    "id" TEXT NOT NULL,
    "interviewId" TEXT NOT NULL,
    "ord" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiInterviewTurn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CandidateSession_candidateId_idx" ON "CandidateSession"("candidateId");

-- CreateIndex
CREATE INDEX "CandidateSession_expiresAt_idx" ON "CandidateSession"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "AiInterview_applicationId_key" ON "AiInterview"("applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "AiInterviewTurn_interviewId_ord_key" ON "AiInterviewTurn"("interviewId", "ord");

-- AddForeignKey
ALTER TABLE "CandidateSession" ADD CONSTRAINT "CandidateSession_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiInterview" ADD CONSTRAINT "AiInterview_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiInterviewTurn" ADD CONSTRAINT "AiInterviewTurn_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "AiInterview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

