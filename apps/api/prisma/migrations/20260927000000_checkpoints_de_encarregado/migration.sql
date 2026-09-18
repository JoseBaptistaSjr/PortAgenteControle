-- Checkpoints de encarregado: o registro de cada coleta de informação numa
-- obra — quem informou, quem recebeu, o período coberto e o que foi dito.
--
-- Só registro: não lança dia nem calcula valor. "Usado no fechamento" não
-- entrou entre as situações: era da conferência por obra, que saiu no ADR 0014.

-- CreateEnum
CREATE TYPE "CheckpointKind" AS ENUM ('QUINTA_PRIMEIRA_SEMANA', 'QUINTA_SEGUNDA_SEMANA', 'FECHAMENTO_QUINZENA', 'AJUSTE_MANUAL', 'OUTRO');

-- CreateEnum
CREATE TYPE "CheckpointStatus" AS ENUM ('PENDENTE', 'CONFERIDO', 'DESCARTADO');

-- CreateTable
CREATE TABLE "Checkpoint" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "collectedOn" DATE NOT NULL,
    "kind" "CheckpointKind" NOT NULL,
    "coversFrom" DATE NOT NULL,
    "coversTo" DATE NOT NULL,
    "reportedBy" TEXT NOT NULL,
    "receivedBy" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "status" "CheckpointStatus" NOT NULL DEFAULT 'PENDENTE',

    CONSTRAINT "Checkpoint_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Checkpoint_siteId_idx" ON "Checkpoint"("siteId");

-- AddForeignKey
ALTER TABLE "Checkpoint" ADD CONSTRAINT "Checkpoint_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

