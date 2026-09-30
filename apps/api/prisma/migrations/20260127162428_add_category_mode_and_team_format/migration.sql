-- AlterTable
ALTER TABLE "categories" ADD COLUMN     "isTeamBased" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mode" TEXT NOT NULL DEFAULT 'both';
