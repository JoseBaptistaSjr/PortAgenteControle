-- A movimentação temporária: uns dias em outra obra, e de volta.
--
-- Só registro: o vínculo, a grade e quem paga a quinzena não mudam. Mudar de
-- obra para valer é a troca de obra (ADR 0016). "Planilha" não entrou entre as
-- fontes: a análise de planilha não foi portada.

-- CreateEnum
CREATE TYPE "MovementSource" AS ENUM ('MANUAL', 'FOLHA_ASSINADA', 'ENCARREGADO', 'AJUSTE');

-- CreateTable
CREATE TABLE "Movement" (
    "id" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "fromSiteId" TEXT NOT NULL,
    "toSiteId" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "reportedBy" TEXT NOT NULL DEFAULT '',
    "source" "MovementSource" NOT NULL,

    CONSTRAINT "Movement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Movement_workerId_idx" ON "Movement"("workerId");

-- AddForeignKey
ALTER TABLE "Movement" ADD CONSTRAINT "Movement_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Movement" ADD CONSTRAINT "Movement_fromSiteId_fkey" FOREIGN KEY ("fromSiteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Movement" ADD CONSTRAINT "Movement_toSiteId_fkey" FOREIGN KEY ("toSiteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

