-- A obra passa do funcionário para cada trecho do vínculo.
--
-- Uma transferência com data precisa de onde ser escrita: o trecho antigo
-- termina na véspera e o novo começa na obra nova. Guardar a obra também no
-- funcionário seria um segundo lugar para o mesmo fato — e os dois
-- desencontrariam na primeira transferência. Ver ADR 0016.
--
-- Todo trecho que já existe herda a obra do funcionário dele, antes de a
-- coluna sair.

-- AlterTable
ALTER TABLE "Employment" ADD COLUMN "siteId" TEXT;

-- Backfill
UPDATE "Employment" AS e
SET "siteId" = w."siteId"
FROM "Worker" AS w
WHERE w."id" = e."workerId";

-- AlterTable
ALTER TABLE "Employment" ALTER COLUMN "siteId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Employment_siteId_idx" ON "Employment"("siteId");

-- AddForeignKey
ALTER TABLE "Employment" ADD CONSTRAINT "Employment_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- DropForeignKey
ALTER TABLE "Worker" DROP CONSTRAINT "Worker_siteId_fkey";

-- DropIndex
DROP INDEX "Worker_siteId_idx";

-- AlterTable
ALTER TABLE "Worker" DROP COLUMN "siteId";
