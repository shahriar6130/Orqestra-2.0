-- Internal mail replaces direct messages; file sharing gets its tables.

-- CreateEnum
CREATE TYPE "MailFolder" AS ENUM ('INBOX', 'ARCHIVE', 'TRASH');

-- CreateEnum
CREATE TYPE "MailKind" AS ENUM ('TO', 'CC');

-- CreateTable
CREATE TABLE "Mail" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "replyToId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "senderTrashedAt" TIMESTAMP(3),
CONSTRAINT "Mail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MailRecipient" (
    "mailId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "MailKind" NOT NULL DEFAULT 'TO',
    "folder" "MailFolder" NOT NULL DEFAULT 'INBOX',
    "readAt" TIMESTAMP(3),
CONSTRAINT "MailRecipient_pkey" PRIMARY KEY ("mailId","userId")
);

-- CreateTable
CREATE TABLE "SharedFile" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "storedName" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "mime" TEXT NOT NULL,
    "note" TEXT,
    "uploaderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedAt" TIMESTAMP(3),
CONSTRAINT "SharedFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SharedFileRecipient" (
    "fileId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seenAt" TIMESTAMP(3),
CONSTRAINT "SharedFileRecipient_pkey" PRIMARY KEY ("fileId","userId")
);

-- CreateIndex
CREATE INDEX "Mail_threadId_createdAt_idx" ON "Mail"("threadId", "createdAt");

-- CreateIndex
CREATE INDEX "Mail_senderId_createdAt_idx" ON "Mail"("senderId", "createdAt");

-- CreateIndex
CREATE INDEX "MailRecipient_userId_folder_idx" ON "MailRecipient"("userId", "folder");

-- CreateIndex
CREATE INDEX "SharedFile_uploaderId_createdAt_idx" ON "SharedFile"("uploaderId", "createdAt");

-- CreateIndex
CREATE INDEX "SharedFileRecipient_userId_idx" ON "SharedFileRecipient"("userId");

-- AddForeignKey
ALTER TABLE "Mail" ADD CONSTRAINT "Mail_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MailRecipient" ADD CONSTRAINT "MailRecipient_mailId_fkey" FOREIGN KEY ("mailId") REFERENCES "Mail"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MailRecipient" ADD CONSTRAINT "MailRecipient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SharedFile" ADD CONSTRAINT "SharedFile_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SharedFileRecipient" ADD CONSTRAINT "SharedFileRecipient_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "SharedFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SharedFileRecipient" ADD CONSTRAINT "SharedFileRecipient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Keep the old direct messages as mail: each message becomes a mail to the other person.
INSERT INTO "Mail" ("id", "threadId", "senderId", "subject", "body", "createdAt")
SELECT m."id", m."conversationId", m."senderId", left(regexp_replace(m."body", E'\\s+', ' ', 'g'), 60), m."body", m."createdAt" FROM "Message" m;

INSERT INTO "MailRecipient" ("mailId", "userId", "kind", "folder", "readAt")
SELECT m."id", cm."userId", 'TO', 'INBOX', CASE WHEN cm."lastReadAt" >= m."createdAt" THEN cm."lastReadAt" ELSE NULL END
FROM "Message" m JOIN "ConversationMember" cm ON cm."conversationId" = m."conversationId" AND cm."userId" <> m."senderId";

-- DropForeignKey
ALTER TABLE "ConversationMember" DROP CONSTRAINT "ConversationMember_conversationId_fkey";

-- DropForeignKey
ALTER TABLE "ConversationMember" DROP CONSTRAINT "ConversationMember_userId_fkey";

-- DropForeignKey
ALTER TABLE "Message" DROP CONSTRAINT "Message_conversationId_fkey";

-- DropForeignKey
ALTER TABLE "Message" DROP CONSTRAINT "Message_senderId_fkey";

-- DropTable
DROP TABLE "Conversation";

-- DropTable
DROP TABLE "ConversationMember";

-- DropTable
DROP TABLE "Message";
