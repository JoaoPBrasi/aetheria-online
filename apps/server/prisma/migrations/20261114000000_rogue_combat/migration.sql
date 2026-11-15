-- Estado de combate do Ladino; preserva personagens e equipamentos existentes.
ALTER TABLE "Character" ADD COLUMN "rogueState" JSONB NOT NULL DEFAULT '{}';
