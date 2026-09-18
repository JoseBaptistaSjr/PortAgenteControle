-- Apelidos de obra e de funcionário: achar pelo nome como ele é falado.
--
-- Únicos entre todos os cadastros, obra e pessoa juntos — a regra mora no
-- domínio, que compara sem acento e sem caixa, coisa que um índice único não
-- faria sozinho.

-- AlterTable
ALTER TABLE "Site" ADD COLUMN "nicknames" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Worker" ADD COLUMN "nicknames" TEXT[] DEFAULT ARRAY[]::TEXT[];
