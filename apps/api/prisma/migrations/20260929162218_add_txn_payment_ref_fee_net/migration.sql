-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "paymentReference" TEXT,
ADD COLUMN     "fee" DECIMAL(14,2),
ADD COLUMN     "netAmount" DECIMAL(14,2);

-- CreateIndex
CREATE INDEX "transactions_status_idx" ON "transactions"("status");
