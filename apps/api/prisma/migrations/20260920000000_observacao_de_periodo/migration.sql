-- A observação do período: texto livre por pessoa e por fechamento.
--
-- Uma por par, e sem linha quando não há recado — apagar o texto apaga a
-- linha. Ver dominio.md §9.

-- CreateTable
CREATE TABLE "PeriodNote" (
    "periodId" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "text" TEXT NOT NULL,

    CONSTRAINT "PeriodNote_pkey" PRIMARY KEY ("periodId","workerId")
);

-- CreateIndex
CREATE INDEX "PeriodNote_workerId_idx" ON "PeriodNote"("workerId");

-- AddForeignKey
ALTER TABLE "PeriodNote" ADD CONSTRAINT "PeriodNote_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodNote" ADD CONSTRAINT "PeriodNote_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
