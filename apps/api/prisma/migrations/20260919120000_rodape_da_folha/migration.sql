-- O rodapé da folha de ponto, na obra.
--
-- É o texto que a obra manda escrever no pé do papel que vai para o canteiro,
-- e não aparece em nenhum outro lugar do sistema. Vazio é o normal.

-- AlterTable
ALTER TABLE "Site" ADD COLUMN "footer" TEXT NOT NULL DEFAULT '';
