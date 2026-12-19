-- AlterTable
ALTER TABLE "Organisation" ADD COLUMN     "siteAbout" TEXT,
ADD COLUMN     "siteActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "siteContact" TEXT,
ADD COLUMN     "siteHeadline" TEXT,
ADD COLUMN     "siteIntro" TEXT;

