-- AlterTable
ALTER TABLE "Offer" ADD COLUMN     "declineReason" TEXT,
ADD COLUMN     "sentAt" TIMESTAMP(3),
ADD COLUMN     "signedAt" TIMESTAMP(3),
ADD COLUMN     "signedName" TEXT,
ADD COLUMN     "startDate" DATE,
ADD COLUMN     "terms" TEXT,
ADD COLUMN     "validUntil" DATE;

-- CreateTable
CREATE TABLE "InterviewSlotRequest" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "slots" TIMESTAMP(3)[],
    "interviewerIds" TEXT[],
    "mode" TEXT NOT NULL DEFAULT 'video',
    "meetingDetails" TEXT,
    "requestedById" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'OPEN',
    "interviewId" TEXT,
    "chosenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InterviewSlotRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InterviewSlotRequest_applicationId_state_idx" ON "InterviewSlotRequest"("applicationId", "state");

-- AddForeignKey
ALTER TABLE "InterviewSlotRequest" ADD CONSTRAINT "InterviewSlotRequest_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
