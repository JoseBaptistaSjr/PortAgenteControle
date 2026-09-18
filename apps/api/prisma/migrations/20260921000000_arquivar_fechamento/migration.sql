-- Arquivar um fechamento: a data em que ele saiu da lista do dia a dia.
--
-- Não é um status novo. Um arquivado é um fechado em tudo — base congelada,
-- recibo definitivo, lançamento recusado — e só deixa de aparecer entre os
-- fechamentos em uso. Nulo é "não arquivado". Ver ADR 0018.

-- AlterTable
ALTER TABLE "Period" ADD COLUMN "archivedOn" DATE;
