-- AlterTable
ALTER TABLE "contest_participants" ADD COLUMN     "teamId" TEXT;

-- CreateTable
CREATE TABLE "contest_teams" (
    "id" TEXT NOT NULL,
    "contestId" TEXT NOT NULL,
    "teamName" TEXT NOT NULL,
    "teamIndex" INTEGER NOT NULL,
    "captainId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contest_teams_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "contest_teams_contestId_teamName_key" ON "contest_teams"("contestId", "teamName");

-- AddForeignKey
ALTER TABLE "contest_participants" ADD CONSTRAINT "contest_participants_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "contest_teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contest_teams" ADD CONSTRAINT "contest_teams_contestId_fkey" FOREIGN KEY ("contestId") REFERENCES "contests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contest_teams" ADD CONSTRAINT "contest_teams_captainId_fkey" FOREIGN KEY ("captainId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
