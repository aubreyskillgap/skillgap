-- AlterTable
ALTER TABLE "contests" ADD COLUMN     "hiddenBy" TEXT[] DEFAULT ARRAY[]::TEXT[];
