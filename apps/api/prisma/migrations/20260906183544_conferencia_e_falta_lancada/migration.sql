-- AlterEnum
ALTER TYPE "EntryKind" ADD VALUE 'ABSENCE';

-- AlterTable
ALTER TABLE "Period" ADD COLUMN     "conferredOn" TIMESTAMP(3);
