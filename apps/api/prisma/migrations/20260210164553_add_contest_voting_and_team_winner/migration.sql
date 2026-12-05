-- AlterTable
ALTER TABLE "contests" ADD COLUMN     "votingStartedAt" TIMESTAMP(3),
ADD COLUMN     "winnerTeamId" TEXT;

-- AlterTable
ALTER TABLE "disputes" ADD COLUMN     "reason" TEXT,
ADD COLUMN     "votes" JSONB;

-- CreateTable
CREATE TABLE "contest_votes" (
    "id" TEXT NOT NULL,
    "contestId" TEXT NOT NULL,
    "voterId" TEXT NOT NULL,
    "selectedWinnerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contest_votes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "contest_votes_contestId_voterId_key" ON "contest_votes"("contestId", "voterId");

-- AddForeignKey
ALTER TABLE "contests" ADD CONSTRAINT "contests_winnerTeamId_fkey" FOREIGN KEY ("winnerTeamId") REFERENCES "contest_teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contest_votes" ADD CONSTRAINT "contest_votes_contestId_fkey" FOREIGN KEY ("contestId") REFERENCES "contests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contest_votes" ADD CONSTRAINT "contest_votes_voterId_fkey" FOREIGN KEY ("voterId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contest_votes" ADD CONSTRAINT "contest_votes_selectedWinnerId_fkey" FOREIGN KEY ("selectedWinnerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
