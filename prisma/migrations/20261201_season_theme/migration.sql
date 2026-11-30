-- Colour palette of each mission season (a key in lib/seasonThemes.ts). Adds one
-- column; existing seasons keep the ruby they already wear.
ALTER TABLE "MissionSeason" ADD COLUMN "theme" TEXT NOT NULL DEFAULT 'ruby';
