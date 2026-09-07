-- AlterTable
ALTER TABLE "User" ADD COLUMN     "referralSignupCreditedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "RewardsSettings" ADD COLUMN     "referralPointsPerSignup" INTEGER NOT NULL DEFAULT 100,
ALTER COLUMN "referralPointsPerConversion" SET DEFAULT 250;

-- DataMigration: bump the ad-post referral bonus for the existing settings row to the new default
UPDATE "RewardsSettings" SET "referralPointsPerConversion" = 250 WHERE id = 1;
