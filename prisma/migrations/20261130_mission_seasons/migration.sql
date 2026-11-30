-- Mission seasons, editable on the admin Season page. Adds one table and fills
-- it with the two seasons that were in code; nothing existing changes.
CREATE TABLE "MissionSeason" (
    "id" INTEGER NOT NULL,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "summaryOpen" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "MissionSeason_pkey" PRIMARY KEY ("id")
);

INSERT INTO "MissionSeason" ("id", "startDate", "endDate", "summaryOpen") VALUES
    (1, NULL, '2026-11-30 00:00:00', COALESCE((SELECT "missionSummaryOpen" FROM "AppSettings" WHERE "id" = 'singleton'), false)),
    (2, '2026-11-30 00:00:00', NULL, false);
