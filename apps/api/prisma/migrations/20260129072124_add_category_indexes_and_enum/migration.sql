/*
  Warnings:

  - The `mode` column on the `categories` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- CreateEnum
CREATE TYPE "CategoryMode" AS ENUM ('online', 'offline', 'both');

-- DropForeignKey
ALTER TABLE "categories" DROP CONSTRAINT "categories_parentId_fkey";

-- AlterTable
ALTER TABLE "categories" ALTER COLUMN "mode" DROP DEFAULT,
ALTER COLUMN "mode" TYPE "CategoryMode" USING "mode"::"CategoryMode",
ALTER COLUMN "mode" SET DEFAULT 'offline';

-- CreateIndex
CREATE INDEX "categories_parentId_idx" ON "categories"("parentId");

-- CreateIndex
CREATE INDEX "categories_mode_idx" ON "categories"("mode");

-- CreateIndex
CREATE INDEX "categories_createdAt_idx" ON "categories"("createdAt");

-- CreateIndex
CREATE INDEX "categories_isTeamBased_idx" ON "categories"("isTeamBased");

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
