-- CreateEnum
CREATE TYPE "CommissionType" AS ENUM ('percentage', 'fixed');

-- CreateTable
CREATE TABLE "system_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "platformCommission" DOUBLE PRECISION NOT NULL DEFAULT 3.0,
    "platformCommissionType" "CommissionType" NOT NULL DEFAULT 'percentage',
    "refereeCommission" DOUBLE PRECISION NOT NULL DEFAULT 2.0,
    "refereeCommissionType" "CommissionType" NOT NULL DEFAULT 'percentage',
    "transferCommission" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "transferCommissionType" "CommissionType" NOT NULL DEFAULT 'percentage',
    "withdrawCommission" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "withdrawCommissionType" "CommissionType" NOT NULL DEFAULT 'percentage',
    "minDeposit" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "maxDeposit" DOUBLE PRECISION NOT NULL DEFAULT 10000000,
    "minWithdrawal" DOUBLE PRECISION NOT NULL DEFAULT 1000,
    "maxWithdrawal" DOUBLE PRECISION NOT NULL DEFAULT 500000,
    "minStake" DOUBLE PRECISION NOT NULL DEFAULT 1000,
    "maxStake" DOUBLE PRECISION NOT NULL DEFAULT 10000000,
    "minTransfer" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "maxTransfer" DOUBLE PRECISION NOT NULL DEFAULT 10000000,
    "paystackSecretKey" TEXT,
    "paystackPublicKey" TEXT,
    "paystackCallbackUrl" TEXT,
    "cloudinaryCloudName" TEXT,
    "cloudinaryApiKey" TEXT,
    "cloudinaryApiSecret" TEXT,
    "currency" TEXT NOT NULL DEFAULT '₦',
    "currencyCode" TEXT NOT NULL DEFAULT 'NGN',
    "maintenanceMode" BOOLEAN NOT NULL DEFAULT false,
    "maintenanceMessage" TEXT DEFAULT 'We are currently undergoing maintenance. Please check back later.',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);
