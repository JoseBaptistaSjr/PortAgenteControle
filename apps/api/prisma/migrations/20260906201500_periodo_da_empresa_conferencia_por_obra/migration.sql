-- O fechamento passa a ser da empresa, e a conferência a ser por obra.
--
-- O período perde a obra e o carimbo de conferência; a conferência ganha
-- tabela própria, com uma linha por (fechamento, obra). Ver ADR 0006.

-- DropForeignKey
ALTER TABLE "Period" DROP CONSTRAINT "Period_siteId_fkey";

-- DropIndex
DROP INDEX "Period_siteId_startsOn_endsOn_key";

-- DropIndex
DROP INDEX "Period_siteId_status_idx";

-- AlterTable
ALTER TABLE "Period" DROP COLUMN "conferredOn",
DROP COLUMN "siteId";

-- CreateTable
CREATE TABLE "Conference" (
    "periodId" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "conferredOn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Conference_pkey" PRIMARY KEY ("periodId","siteId")
);

-- CreateIndex
CREATE INDEX "Conference_siteId_idx" ON "Conference"("siteId");

-- CreateIndex
CREATE UNIQUE INDEX "Period_startsOn_endsOn_key" ON "Period"("startsOn", "endsOn");

-- AddForeignKey
ALTER TABLE "Conference" ADD CONSTRAINT "Conference_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conference" ADD CONSTRAINT "Conference_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

