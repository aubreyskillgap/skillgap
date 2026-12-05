/*
  Warnings:

  - You are about to drop the column `wagerAmount` on the `contests` table. All the data in the column will be lost.
  - You are about to drop the column `wagerAmount` on the `disputes` table. All the data in the column will be lost.
  - Added the required column `stake` to the `contests` table without a default value. This is not possible if the table is not empty.
  - Added the required column `stake` to the `disputes` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "contests" DROP COLUMN "wagerAmount",
ADD COLUMN     "stake" DOUBLE PRECISION NOT NULL;

-- AlterTable
ALTER TABLE "disputes" DROP COLUMN "wagerAmount",
ADD COLUMN     "stake" DOUBLE PRECISION NOT NULL;
