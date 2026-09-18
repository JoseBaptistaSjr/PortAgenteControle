-- A agenda do escritório: lembretes anotados à mão, vários por dia.
--
-- Concluir não apaga: compromisso cumprido é histórico útil. Apagar é para o
-- que foi anotado errado.

-- CreateTable
CREATE TABLE "Reminder" (
    "id" TEXT NOT NULL,
    "onDay" DATE NOT NULL,
    "text" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Reminder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Reminder_onDay_idx" ON "Reminder"("onDay");
