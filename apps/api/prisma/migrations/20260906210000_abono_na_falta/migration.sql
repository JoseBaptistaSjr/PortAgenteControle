-- O abono: uma marca na falta, e nada mais.
--
-- Ele impede aquele dia de zerar a gratificação do período, e não muda
-- nenhum outro valor. Ver ADR 0007.

-- AlterTable
ALTER TABLE "DailyEntry" ADD COLUMN     "waived" BOOLEAN NOT NULL DEFAULT false;

