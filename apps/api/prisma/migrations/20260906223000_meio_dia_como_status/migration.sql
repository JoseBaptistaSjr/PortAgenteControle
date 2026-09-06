-- Meio dia vira status próprio, e o amount some com ele.
--
-- Meia diária deixa de ser "um dia trabalhado menor" e passa a ser o que o
-- negócio diz que é: paga metade e zera a gratificação do período, como a
-- falta. Com isso o WORKED só existe para o dia em que a presença não é o
-- padrão -- o turno de sábado -- e nunca é parcial. Ver ADR 0008.

-- AlterEnum
ALTER TYPE "EntryKind" ADD VALUE 'HALF_DAY';

-- AlterTable
ALTER TABLE "DailyEntry" DROP COLUMN "amount";

-- DropEnum
DROP TYPE "DayAmount";

