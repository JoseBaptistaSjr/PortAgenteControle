-- Abonar o dia de uma obra inteira: a marca do que o gesto fez em cada
-- lançamento, para desfazer devolver exatamente o que havia.
--
-- CREATED: o dia estava vazio, e desfazer apaga o lançamento. WAIVED: havia
-- falta ou meia diária, e desfazer tira o abono. Nulo: lançamento à mão, que o
-- desfazer não toca. Ver o ADR 0007, revisto.

-- CreateEnum
CREATE TYPE "ColumnMark" AS ENUM ('CREATED', 'WAIVED');

-- AlterTable
ALTER TABLE "DailyEntry" ADD COLUMN "columnMark" "ColumnMark";
