-- AlterTable
ALTER TABLE "User" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "PasswordResetOtp" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;
