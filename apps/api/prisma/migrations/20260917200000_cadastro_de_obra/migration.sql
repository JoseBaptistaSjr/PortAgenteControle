-- O cadastro da obra: local, tipo de folha, controle de frequência e ativa.
--
-- Local e tipo de folha são obrigatórios e não têm valor padrão no schema:
-- quem cadastra a obra diz os dois. O padrão abaixo existe só para as linhas
-- que já existiam antes desta migração, e sai no mesmo passo.

-- CreateEnum
CREATE TYPE "SheetType" AS ENUM ('SEMANAL', 'DIARIA', 'NENHUMA');

-- CreateEnum
CREATE TYPE "AttendanceControl" AS ENUM ('INTERNO_DIARIO', 'ENCARREGADO_PERIODICO');

-- AlterTable
ALTER TABLE "Site" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "attendanceControl" "AttendanceControl" NOT NULL DEFAULT 'ENCARREGADO_PERIODICO',
ADD COLUMN     "location" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "sheetType" "SheetType" NOT NULL DEFAULT 'SEMANAL';

-- AlterTable
ALTER TABLE "Site" ALTER COLUMN "location" DROP DEFAULT,
ALTER COLUMN "sheetType" DROP DEFAULT;
