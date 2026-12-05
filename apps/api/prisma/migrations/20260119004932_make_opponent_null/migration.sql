-- DropForeignKey
ALTER TABLE "contests" DROP CONSTRAINT "contests_opponentId_fkey";

-- AlterTable
ALTER TABLE "contests" ALTER COLUMN "opponentId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "contests" ADD CONSTRAINT "contests_opponentId_fkey" FOREIGN KEY ("opponentId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
