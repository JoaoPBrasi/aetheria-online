-- AlterTable Account
ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS "username" VARCHAR(30);
ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS "passwordHash" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Account_username_key" ON "Account"("username");

-- AlterTable Character
ALTER TABLE "Character" ADD COLUMN IF NOT EXISTS "class" VARCHAR(20) NOT NULL DEFAULT 'warrior';
ALTER TABLE "Character" ADD COLUMN IF NOT EXISTS "eyeColor" VARCHAR(7) NOT NULL DEFAULT '#2b4d59';
