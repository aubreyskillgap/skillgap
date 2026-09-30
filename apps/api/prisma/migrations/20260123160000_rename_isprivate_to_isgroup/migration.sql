-- RenameTable
ALTER TABLE "contests" RENAME COLUMN "isPrivate" TO "isGroup";
ALTER TABLE "disputes" RENAME COLUMN "isPrivate" TO "isGroup";

-- DriftSync: pendingRefereeEmail was added outside of migrations
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='contests' AND column_name='pendingRefereeEmail') THEN
    ALTER TABLE "contests" ADD COLUMN "pendingRefereeEmail" TEXT;
  END IF;
END $$;
