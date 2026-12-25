ALTER TABLE "Candidate" ADD COLUMN "lastSignedInAt" TIMESTAMP(3);

-- Preserve sign-ins still visible in historical session rows; older purged sessions cannot be recovered.
UPDATE "Candidate" c SET "lastSignedInAt" = (
  SELECT MAX(s."createdAt") FROM "CandidateSession" s WHERE s."candidateId" = c.id
) WHERE c."emailVerifiedAt" IS NOT NULL AND c.email NOT LIKE '%@anonymised.invalid';

CREATE INDEX "Candidate_lastSignedInAt_idx" ON "Candidate"("lastSignedInAt");