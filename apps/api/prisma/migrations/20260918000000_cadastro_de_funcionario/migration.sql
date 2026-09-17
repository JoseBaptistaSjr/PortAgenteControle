-- O cadastro da pessoa: função, vínculo e observações.
--
-- A função é obrigatória e não tem valor padrão no schema: quem cadastra diz
-- qual é. O padrão abaixo existe só para as linhas que já existiam antes desta
-- migração, e sai no mesmo passo.

-- CreateEnum
CREATE TYPE "Bond" AS ENUM ('COM_CARTEIRA', 'SEM_CARTEIRA', 'TERCEIRIZADO', 'DIARISTA', 'NAO_INFORMADO');

-- AlterTable
ALTER TABLE "Worker" ADD COLUMN     "bond" "Bond" NOT NULL DEFAULT 'NAO_INFORMADO',
ADD COLUMN     "notes" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "role" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Worker" ALTER COLUMN "role" DROP DEFAULT;
