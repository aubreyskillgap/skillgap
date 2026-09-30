/*
  Warnings:

  - Made the column `type` on table `activities` required. This step will fail if there are existing NULL values in that column.
  - Made the column `description` on table `activities` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "public"."activities" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "referenceId" TEXT,
ADD COLUMN     "referenceType" TEXT,
ALTER COLUMN "type" SET NOT NULL,
ALTER COLUMN "description" SET NOT NULL,
ALTER COLUMN "personal" SET DEFAULT false;
