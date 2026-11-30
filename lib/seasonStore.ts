import { cache } from "react";
import { prisma } from "@/lib/db";
import { makeSeason, SEASONS, type Season } from "@/lib/seasons";

/**
 * The seasons the admin has set, oldest first. Read once per request and never
 * cached beyond it, so an edit on the Season page shows at once.
 *
 * A database without the table yet (deployed before `migrate deploy`) falls
 * back to the dates that used to be in code rather than taking every page down;
 * any other failure is a real one and throws.
 */
export const loadSeasons = cache(async (): Promise<Season[]> => {
  try {
    const rows = await prisma.missionSeason.findMany({ orderBy: { id: "asc" } });
    if (rows.length > 0) return rows.map((r) => makeSeason(r.id, r.startDate, r.endDate, r.summaryOpen));
  } catch (e) {
    if ((e as { code?: string }).code !== "P2021") throw e;
  }
  const settings = await prisma.appSettings.findUnique({
    where: { id: "singleton" },
    select: { missionSummaryOpen: true },
  });
  return SEASONS.map((s) => ({ ...s, summaryOpen: s.id === 1 && (settings?.missionSummaryOpen ?? false) }));
});
