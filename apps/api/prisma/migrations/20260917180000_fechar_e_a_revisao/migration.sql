-- A conferência por obra deixa de existir: fechar a quinzena é a revisão.
--
-- O dia útil vazio vale presença desde o primeiro dia, como prévia, e a base
-- de remuneração congela no fechamento, não mais na conferência. Ver ADR 0014.
--
-- As bases já congeladas ficam como estão: elas são a cópia do cadastro que
-- valeu para aquela quinzena, e apagá-las reescreveria o passado.

-- DropForeignKey
ALTER TABLE "Conference" DROP CONSTRAINT "Conference_periodId_fkey";

-- DropForeignKey
ALTER TABLE "Conference" DROP CONSTRAINT "Conference_siteId_fkey";

-- DropTable
DROP TABLE "Conference";
