ALTER TABLE "Character" ADD COLUMN "gender" VARCHAR(6) NOT NULL DEFAULT 'male';
ALTER TABLE "Character" ADD CONSTRAINT "Character_gender_check" CHECK ("gender" IN ('male', 'female'));
