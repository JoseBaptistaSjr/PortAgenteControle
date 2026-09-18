-- O histórico de alterações: uma linha por escrita que deu certo.
--
-- Gravado pelo servidor, e não por cada rota, para nenhuma poder esquecer. Só
-- se acrescenta: nada atualiza nem apaga uma linha daqui.

-- CreateTable
CREATE TABLE "HistoryEntry" (
    "id" SERIAL NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "params" JSONB NOT NULL,
    "body" JSONB,

    CONSTRAINT "HistoryEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HistoryEntry_at_idx" ON "HistoryEntry"("at");
