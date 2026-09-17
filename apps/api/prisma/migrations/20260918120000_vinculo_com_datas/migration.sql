-- O vínculo com datas: admissão, saída e readmissão, como histórico.
--
-- Quem já existe ganha um vínculo aberto desde o primeiro fechamento, ou desde
-- hoje se não houver fechamento nenhum. Sem isso, toda pessoa cadastrada antes
-- desta migração passaria a estar "antes da admissão" em todo dia, e sumiria
-- de todas as quinzenas. Ver ADR 0015.

-- CreateTable
CREATE TABLE "Employment" (
    "id" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE,

    CONSTRAINT "Employment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Employment_workerId_idx" ON "Employment"("workerId");

-- AddForeignKey
ALTER TABLE "Employment" ADD CONSTRAINT "Employment_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill
INSERT INTO "Employment" ("id", "workerId", "startsOn")
SELECT
    'vinculo-' || "id",
    "id",
    COALESCE((SELECT MIN("startsOn") FROM "Period"), CURRENT_DATE)
FROM "Worker";
