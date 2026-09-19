-- Afastado, férias e sumido: períodos em que a pessoa não está trabalhando.
--
-- Preenchem os dias sem lançamento. Nenhum paga a diária; só o sumido zera a
-- gratificação; afastado e sumido tiram a cesta. O fim fica em aberto enquanto
-- ninguém sabe. Decisão do dono do produto em 2026-09-19.

-- CreateEnum
CREATE TYPE "LeaveKind" AS ENUM ('AFASTADO', 'FERIAS', 'SUMIDO');

-- CreateTable
CREATE TABLE "Leave" (
    "id" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "kind" "LeaveKind" NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE,
    "note" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Leave_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Leave_workerId_idx" ON "Leave"("workerId");

-- AddForeignKey
ALTER TABLE "Leave" ADD CONSTRAINT "Leave_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

