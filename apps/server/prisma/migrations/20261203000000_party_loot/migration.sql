ALTER TABLE "GameActionReceipt"
ADD COLUMN "partyLootRolls" JSONB NOT NULL DEFAULT '[]';

CREATE TABLE "PendingLoot" (
    "characterId" UUID NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
    CONSTRAINT "PendingLoot_pkey" PRIMARY KEY ("characterId", "itemId")
);

ALTER TABLE "PendingLoot"
ADD CONSTRAINT "PendingLoot_characterId_fkey" FOREIGN KEY ("characterId")
REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
