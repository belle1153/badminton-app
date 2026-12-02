import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";
import { type RankTheme } from "@/lib/levels";
import { loadClubPlayDays, PROGRESS_SIGNUP_SELECT, type ProgressSignUp } from "@/lib/playerProgress";
import { loadQuestExpByAthleteBySeason } from "@/lib/questProgress";
import { buildSeasonedProgress, type SeasonedProgress } from "@/lib/seasonProgress";
import { currentSeason, packSeasons, unpackSeasons, type Season, type SeasonId } from "@/lib/seasons";
import { loadSeasons } from "@/lib/seasonStore";

export interface LeaderboardEntry {
  rank: number;
  athleteId: string;
  name: string;
  hasPhoto: boolean;
  photoVersion: number;
  exp: number;
  level: number;
  rankTitle: string;
  theme: RankTheme;
  days: number;
  games: number;
  /** The season `exp`, `days` and `games` are counted over. */
  season: SeasonId;
}

export interface RankableRow {
  athleteId: string;
  name: string;
  exp: number;
  days: number;
  games: number;
}

/**
 * Orders players and assigns places. Ties share a place so nobody is put below someone they're level with on an arbitrary
 * tiebreak — with a roster this small, an unexplained ordering between equals
 * is the kind of thing people notice.
 *
 * The place after a tie is the next number (1, 2, 2, 3), so there is always a
 * third. `skipTied` is the older rule (1, 2, 2, 4), kept for Season 1 only: its
 * places were announced and its prizes given under it.
 *
 * EXP decides, then days played, then games, then name for a stable order.
 */
export function rankPlayers<T extends RankableRow>(rows: T[], skipTied = false): (T & { rank: number })[] {
  const sorted = [...rows].sort(
    (a, b) =>
      b.exp - a.exp ||
      b.days - a.days ||
      b.games - a.games ||
      a.name.localeCompare(b.name, "th")
  );

  const out: (T & { rank: number })[] = [];
  let lastExp: number | null = null;
  let lastRank = 0;
  sorted.forEach((row, i) => {
    const rank = lastExp != null && row.exp === lastExp ? lastRank : skipTied ? i + 1 : lastRank + 1;
    lastExp = row.exp;
    lastRank = rank;
    out.push({ ...row, rank });
  });
  return out;
}

/**
 * Every athlete's seasoned progress, in one pass over every sign-up rather than
 * calling loadSeasonedProgress per athlete, which would be two queries each —
 * roughly 160 round trips for the current roster.
 */
async function loadRoster(now: Date, seasons: Season[]) {
  const [signUps, clubDays, athletes, withPhoto, questExp] = await Promise.all([
    prisma.signUp.findMany({
      // Withdrawn rows too: they carry the Season 2 withdrawal penalty.
      where: { athleteId: { not: null } },
      select: { athleteId: true, ...PROGRESS_SIGNUP_SELECT },
    }),
    loadClubPlayDays(),
    prisma.athlete.findMany({
      select: { id: true, name: true, updatedAt: true },
    }),
    // Only who has a photo: photoUrl holds the whole image as a data URL, and
    // reading everyone's on each view burns the database's transfer quota.
    prisma.athlete.findMany({ where: { photoUrl: { not: null } }, select: { id: true } }),
    loadQuestExpByAthleteBySeason(now, seasons),
  ]);

  const byAthlete = new Map<string, ProgressSignUp[]>();
  for (const s of signUps) {
    if (!s.athleteId) continue;
    const list = byAthlete.get(s.athleteId);
    if (list) list.push(s);
    else byAthlete.set(s.athleteId, [s]);
  }

  // The same seasoned calculation the profile uses — computing EXP separately
  // here is how the two drifted apart when badges started paying out.
  const photoIds = new Set(withPhoto.map((a) => a.id));
  const byId = new Map(athletes.map((a) => [a.id, { ...a, hasPhoto: photoIds.has(a.id) }]));
  const out: { athlete: (typeof athletes)[number] & { hasPhoto: boolean }; seasoned: SeasonedProgress }[] = [];
  for (const [athleteId, playerSignUps] of byAthlete) {
    const athlete = byId.get(athleteId);
    if (!athlete) continue;
    out.push({
      athlete,
      seasoned: buildSeasonedProgress(
        athleteId,
        playerSignUps,
        clubDays,
        questExp.get(athleteId) ?? new Map(),
        now,
        seasons
      ),
    });
  }
  return out;
}

/**
 * Ranks one season. `lifetimeLevel` shows the player's real level (the live
 * leaderboard); otherwise the level is that season's alone — "Lv at the end of
 * Season 1" on the hall of fame, which must not move during later seasons.
 *
 * Counts places, not people: cutting at a fixed number of players would drop
 * someone who is genuinely tied with the last person shown, which is exactly
 * the unfairness the shared-place ranking exists to avoid. A big tie can
 * therefore return more than `maxRank` players, and that's correct.
 */
async function rankSeason(
  seasonId: SeasonId,
  maxRank: number,
  now: Date,
  lifetimeLevel: boolean,
  seasons: Season[]
): Promise<LeaderboardEntry[]> {
  const roster = await loadRoster(now, seasons);
  const picked = new Map<string, { athlete: (typeof roster)[number]["athlete"]; s: SeasonedProgress; season: SeasonedProgress["current"] }>();
  const rows: RankableRow[] = [];
  for (const { athlete, seasoned } of roster) {
    const season = seasoned.seasons.find((x) => x.season.id === seasonId);
    // Negative counts too (withdrew before playing): it ranks at the bottom
    // so the −100 is visible. Only "nothing yet" is left off.
    if (!season || season.progress.exp.total === 0) continue;
    picked.set(athlete.id, { athlete, s: seasoned, season });
    rows.push({
      athleteId: athlete.id,
      name: athlete.name,
      exp: season.progress.exp.total,
      days: season.progress.daysPlayed,
      games: season.progress.gamesPlayed,
    });
  }

  return rankPlayers(rows, seasonId === 1)
    .filter((r) => r.rank <= maxRank)
    .map((r) => {
      const { athlete, s, season } = picked.get(r.athleteId)!;
      const level = lifetimeLevel ? s.level : season.progress.level;
      return {
        rank: r.rank,
        athleteId: r.athleteId,
        name: r.name,
        hasPhoto: athlete.hasPhoto,
        photoVersion: athlete.updatedAt.getTime(),
        exp: r.exp,
        level: level.level,
        rankTitle: level.rank,
        theme: level.theme,
        days: r.days,
        games: r.games,
        season: seasonId,
      };
    });
}

/** One season's final table, with each player's level from that season alone. */
export function loadSeasonLeaderboard(
  seasonId: SeasonId,
  seasons: Season[],
  maxRank = Infinity,
  now: Date = new Date()
): Promise<LeaderboardEntry[]> {
  return rankSeason(seasonId, maxRank, now, false, seasons);
}

const ranksForSeason = unstable_cache(
  async (seasonId: SeasonId, packed: string): Promise<Record<string, number>> =>
    Object.fromEntries((await loadSeasonLeaderboard(seasonId, unpackSeasons(packed))).map((e) => [e.athleteId, e.rank])),
  ["season-ranks"],
  { revalidate: 3600 }
);

/**
 * A finished season's places by athlete id, for the profile's souvenir shelf.
 * Building the table reads every sign-up, so it is kept for an hour: a finished
 * season only moves when an admin corrects an old game or payment, or moves a
 * season's dates — which is why the dates are part of the key.
 */
export function cachedSeasonRanks(seasonId: SeasonId, seasons: Season[]): Promise<Record<string, number>> {
  return ranksForSeason(seasonId, packSeasons(seasons));
}

const LEADERBOARD_TTL_MS = 5 * 60_000;

const leaderboardForSlot = unstable_cache(
  async (seasonId: SeasonId, slot: number, packed: string): Promise<LeaderboardEntry[]> => {
    void slot; // only part of the cache key
    return rankSeason(seasonId, Infinity, new Date(), true, unpackSeasons(packed));
  },
  ["leaderboard"],
  { revalidate: 3600 }
);

/**
 * The live leaderboard (this season's EXP, the player's lifetime level), rebuilt
 * at most every five minutes: one build reads the whole club's history, ~1.7 MB.
 * The time slot is part of the key because `revalidate` alone serves the old
 * table to the first visitor after a quiet spell — the morning after a play day
 * would open on yesterday's ranking.
 */
export async function cachedLeaderboard(now: Date = new Date()): Promise<LeaderboardEntry[]> {
  const seasons = await loadSeasons();
  const slot = Math.floor(now.getTime() / LEADERBOARD_TTL_MS);
  return leaderboardForSlot(currentSeason(now, seasons).id, slot, packSeasons(seasons));
}
