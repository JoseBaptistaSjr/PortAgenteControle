-- O cadastro de remuneração no funcionário, e a diária que pode faltar.
--
-- A conferência copia daqui para a base do período. Ausente não é zero: zero
-- seria uma resposta, e ausente é o cadastro nunca ter tido o valor -- o
-- cálculo recusa em vez de estimar. Ver ADR 0012.

-- AlterTable
ALTER TABLE "PeriodWageBase" ALTER COLUMN "dailyWageCents" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Worker" ADD COLUMN     "allowanceCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "dailyWageCents" INTEGER,
ADD COLUMN     "regime" "WageRegime" NOT NULL DEFAULT 'PROPRIO';

