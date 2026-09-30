-- AlterTable
ALTER TABLE "permissions" ADD COLUMN     "description" TEXT,
ADD COLUMN     "module" TEXT;

-- AlterTable
ALTER TABLE "roles" ADD COLUMN     "description" TEXT;
