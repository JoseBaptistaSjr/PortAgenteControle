-- O vínculo passa a ser congelado com a base da quinzena, porque passou a
-- mudar dinheiro: só o regime próprio com carteira recebe o dia abonado (ADR
-- 0007, revisto em 2026-09-19). Lido do cadastro de hoje, mudar o vínculo de
-- alguém mudaria uma quinzena já fechada.

-- AlterTable
ALTER TABLE "PeriodWageBase" ADD COLUMN     "bond" "Bond" NOT NULL DEFAULT 'NAO_INFORMADO';


-- As bases já congeladas recebem o vínculo que a pessoa tem hoje: é o melhor
-- que se sabe, e numa instância sem quinzena fechada não há o que preencher.
UPDATE "PeriodWageBase" AS base
SET "bond" = worker."bond"
FROM "Worker" AS worker
WHERE worker."id" = base."workerId";
