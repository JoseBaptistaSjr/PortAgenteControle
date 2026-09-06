-- O regime de remuneração, congelado com o resto da base.
--
-- Eixo independente do vínculo: um terceirizado pode estar fora do cálculo, e
-- um registrado também. Ver ADR 0010.

-- CreateEnum
CREATE TYPE "WageRegime" AS ENUM ('PROPRIO', 'SEM_GRATIFICACAO', 'FORA_DO_CALCULO');

-- AlterTable
ALTER TABLE "PeriodWageBase" ADD COLUMN     "regime" "WageRegime" NOT NULL DEFAULT 'PROPRIO';

