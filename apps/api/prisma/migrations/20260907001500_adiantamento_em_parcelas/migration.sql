-- O adiantamento em parcelas, e o saldo que deixa de ser coluna.
--
-- O valor cheio fica no adiantamento; cada parcela é cobrada num fechamento
-- escolhido; e o saldo é a subtração, calculada toda vez. Saldo guardado é
-- saldo que desencontra. Ver ADR 0011.

-- AlterTable
ALTER TABLE "PeriodWageBase" DROP COLUMN "advanceCents";

-- CreateTable
CREATE TABLE "Advance" (
    "id" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "totalCents" INTEGER NOT NULL,

    CONSTRAINT "Advance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdvanceInstalment" (
    "id" TEXT NOT NULL,
    "advanceId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,

    CONSTRAINT "AdvanceInstalment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Advance_workerId_idx" ON "Advance"("workerId");

-- CreateIndex
CREATE INDEX "AdvanceInstalment_periodId_idx" ON "AdvanceInstalment"("periodId");

-- CreateIndex
CREATE UNIQUE INDEX "AdvanceInstalment_advanceId_periodId_key" ON "AdvanceInstalment"("advanceId", "periodId");

-- AddForeignKey
ALTER TABLE "Advance" ADD CONSTRAINT "Advance_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdvanceInstalment" ADD CONSTRAINT "AdvanceInstalment_advanceId_fkey" FOREIGN KEY ("advanceId") REFERENCES "Advance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdvanceInstalment" ADD CONSTRAINT "AdvanceInstalment_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

