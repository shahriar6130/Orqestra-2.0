-- Per-job settings for the AI interview: instructions for the AI, the language it speaks and how tough it is.
-- (How long it runs is the existing aiInterviewQuestions.)
ALTER TABLE "Job" ADD COLUMN "aiInterviewInstructions" TEXT,
ADD COLUMN "aiInterviewLanguage" TEXT NOT NULL DEFAULT 'en',
ADD COLUMN "aiInterviewStyle" TEXT NOT NULL DEFAULT 'standard';
