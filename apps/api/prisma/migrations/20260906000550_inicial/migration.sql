-- CreateEnum
CREATE TYPE "PeriodStatus" AS ENUM ('NOT_OPENED', 'OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "EntryKind" AS ENUM ('WORKED', 'SICK_NOTE');

-- CreateEnum
CREATE TYPE "DayAmount" AS ENUM ('FULL', 'HALF');

-- CreateTable
CREATE TABLE "Site" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Site_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Worker" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,

    CONSTRAINT "Worker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Period" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "status" "PeriodStatus" NOT NULL,

    CONSTRAINT "Period_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyEntry" (
    "id" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "onDay" DATE NOT NULL,
    "kind" "EntryKind" NOT NULL,
    "amount" "DayAmount",

    CONSTRAINT "DailyEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeriodWageBase" (
    "periodId" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "dailyWageCents" INTEGER NOT NULL,
    "bonusPerDayCents" INTEGER NOT NULL DEFAULT 0,
    "allowanceCents" INTEGER NOT NULL DEFAULT 0,
    "advanceCents" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PeriodWageBase_pkey" PRIMARY KEY ("periodId","workerId")
);

-- CreateIndex
CREATE INDEX "Worker_siteId_idx" ON "Worker"("siteId");

-- CreateIndex
CREATE INDEX "Period_siteId_status_idx" ON "Period"("siteId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Period_siteId_startsOn_endsOn_key" ON "Period"("siteId", "startsOn", "endsOn");

-- CreateIndex
CREATE INDEX "DailyEntry_periodId_idx" ON "DailyEntry"("periodId");

-- CreateIndex
CREATE UNIQUE INDEX "DailyEntry_workerId_onDay_key" ON "DailyEntry"("workerId", "onDay");

-- AddForeignKey
ALTER TABLE "Worker" ADD CONSTRAINT "Worker_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Period" ADD CONSTRAINT "Period_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyEntry" ADD CONSTRAINT "DailyEntry_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyEntry" ADD CONSTRAINT "DailyEntry_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodWageBase" ADD CONSTRAINT "PeriodWageBase_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodWageBase" ADD CONSTRAINT "PeriodWageBase_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
