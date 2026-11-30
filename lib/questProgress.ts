import { prisma } from "@/lib/db";
import { currentSeason, SEASONS, seasonOf, startedSeasons, type Season, type SeasonId } from "@/lib/seasons";
import { loadSeasons } from "@/lib/seasonStore";
import {
  isPerDayKind,
  evaluateQuest,
  signedUpBeforeDay,
  startedQuests,
  questStatus,
  type QuestDef,
  type QuestPlayerFacts,
  type QuestProgress,
  type QuestStatus,
} from "@/lib/quests";

export interface QuestWithProgress extends QuestDef {
  progress: QuestProgress;
  /** Whether the window is still open — a finished quest still counts. */
  status: QuestStatus;
}

/**
 * Quest EXP a player has earned. Sums `earnedExp`, not `expReward`, because a
 * per-day quest pays a multiple of its reward — one definition, many payouts.
 */
export function questExp(quests: QuestWithProgress[]): number {
  return quests.reduce((n, q) => n + q.progress.earnedExp, 0);
}

type QuestRow = {
  id: string;
  title: string;
  kind: string;
  icon: string;
  startDate: Date;
  endDate: Date;
  target: number | null;
  expReward: number;
  active: boolean;
};

const toQuestDef = (r: QuestRow): QuestDef => ({
  id: r.id,
  title: r.title,
  kind: r.kind,
  icon: r.icon,
  startDate: r.startDate,
  endDate: r.endDate,
  target: r.target,
  expReward: r.expReward,
  active: r.active,
});

export async function loadQuests(activeOnly = true): Promise<QuestDef[]> {
  const rows = await prisma.quest.findMany({
    where: activeOnly ? { active: true } : {},
    orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
  });
  return rows.map(toQuestDef);
}

/** One session, in the shape the quest maths needs. */
export interface QuestSession {
  date: Date;
  signUps: {
    athleteId: string | null;
    name: string;
    addedByAdmin: boolean;
    checkedInAt: Date | null;
    createdAt: Date;
    matchSlots: { match: { finishedAt: Date | null } }[];
  }[];
}

/**
 * Load, in exactly two queries, everything the open quests need to score any or
 * every player over their combined window. Shared by the single-player profile
 * and the whole-roster leaderboard so neither pays a per-player round trip.
 */
async function loadQuestData(
  quests: QuestDef[]
): Promise<{ sessions: QuestSession[]; clubDays: Date[] }> {
  const from = new Date(Math.min(...quests.map((q) => q.startDate.getTime())));
  const to = new Date(Math.max(...quests.map((q) => q.endDate.getTime())));

  const [sessions, clubDays] = await Promise.all([
    prisma.session.findMany({
      where: { date: { gte: from, lt: to } },
      select: {
        date: true,
        signUps: {
          where: { status: { not: "WITHDRAWN" } },
          orderBy: { createdAt: "asc" },
          select: {
            athleteId: true,
            // The roster view names people without a second query; the same
            // rows already carry it.
            name: true,
            // Who signed themselves up (false) vs an admin quick-add (true) —
            // "fastest to sign up" only ranks genuine user-side sign-ups.
            addedByAdmin: true,
            checkedInAt: true,
            // When they got on the list — "sign up by midnight" is judged on it.
            createdAt: true,
            matchSlots: { select: { match: { select: { finishedAt: true } } } },
          },
        },
      },
    }),
    prisma.session
      .findMany({
        where: { date: { gte: from, lt: to }, matches: { some: { finishedAt: { not: null } } } },
        select: { date: true },
        orderBy: { date: "asc" },
      })
      .then((rows) => rows.map((r) => r.date)),
  ]);

  return { sessions, clubDays };
}

/**
 * Score one athlete against the open quests from already-loaded data — pure, no
 * queries, so the leaderboard can score the whole roster from one fetch.
 *
 * Sign-up placings are worked out per session across ALL players, because
 * "fastest to sign up" is inherently a comparison — a single player's own rows
 * can't tell you where they came.
 */
function evaluateAthlete(
  athleteId: string,
  quests: QuestDef[],
  sessions: QuestSession[],
  clubDays: Date[],
  now: Date = new Date()
): QuestWithProgress[] {
  return quests.map((q) => {
    const inWindow = sessions.filter(
      (s) => s.date.getTime() >= q.startDate.getTime() && s.date.getTime() < q.endDate.getTime()
    );

    const daysPlayed: Date[] = [];
    let gamesPlayed = 0;
    let checkinDays = 0;
    let bestSignupPlace: number | null = null;
    const signupPlaces: number[] = [];
    let earlySignupDays = 0;

    for (const s of inWindow) {
      // Sign-up order counts only genuine user-side sign-ups — an admin
      // quick-add neither takes a placing itself nor shifts the people who did
      // sign themselves up.
      const userSignups = s.signUps.filter((su) => !su.addedByAdmin);
      const place = userSignups.findIndex((su) => su.athleteId === athleteId);
      if (place >= 0) {
        signupPlaces.push(place + 1);
        if (bestSignupPlace == null || place + 1 < bestSignupPlace) bestSignupPlace = place + 1;
      }

      const mine = s.signUps.find((su) => su.athleteId === athleteId);
      if (!mine) continue;
      // Withdrawn rows are already filtered out, so withdrawing loses it.
      if (signedUpBeforeDay(mine.createdAt, s.date)) earlySignupDays++;
      // Attendance = checked in that day, whether or not a game finished.
      if (mine.checkedInAt != null) checkinDays++;
      const finished = mine.matchSlots.filter((ms) => ms.match.finishedAt != null).length;
      if (finished > 0) {
        gamesPlayed += finished;
        daysPlayed.push(s.date);
      }
    }

    const facts: QuestPlayerFacts = {
      daysPlayed,
      gamesPlayed,
      checkinDays,
      bestSignupPlace,
      signupPlaces,
      earlySignupDays,
    };
    const clubDaysInRange = clubDays.filter(
      (d) => d.getTime() >= q.startDate.getTime() && d.getTime() < q.endDate.getTime()
    );
    return {
      ...q,
      progress: evaluateQuest(q, facts, clubDaysInRange),
      status: questStatus(q, now),
    };
  });
}

/**
 * One player's standing on every quest that has started — finished AND
 * switched-off ones included, so neither the window closing nor an admin
 * tidying the list takes back EXP already earned.
 *
 * The caller renders `visibleQuests(…)` of this and sums `questExp(…)` over all
 * of it: hidden quests still pay, they just aren't shown.
 */
export async function loadQuestProgress(
  athleteId: string,
  now: Date = new Date()
): Promise<QuestWithProgress[]> {
  const quests = startedQuests(await loadQuests(false), now);
  if (quests.length === 0) return [];
  const { sessions, clubDays } = await loadQuestData(quests);
  return evaluateAthlete(athleteId, quests, sessions, clubDays, now);
}

/**
 * Quest EXP for every player at once, so the profile and the leaderboard can
 * never disagree about someone's total. Two queries total — the whole roster is
 * scored in memory rather than re-querying per athlete (which cost ~2 round
 * trips each, and on serverless Postgres that is seconds on a full leaderboard).
 */
export async function loadQuestExpByAthlete(now: Date = new Date()): Promise<Map<string, number>> {
  const quests = startedQuests(await loadQuests(false), now);
  const out = new Map<string, number>();
  if (quests.length === 0) return out;

  const { sessions, clubDays } = await loadQuestData(quests);

  // Everyone who appears in the window — derived from the data already loaded,
  // so there is no extra "distinct athlete" query either.
  const athleteIds = new Set<string>();
  for (const s of sessions) for (const su of s.signUps) if (su.athleteId) athleteIds.add(su.athleteId);

  for (const athleteId of athleteIds) {
    const exp = questExp(evaluateAthlete(athleteId, quests, sessions, clubDays, now));
    if (exp > 0) out.set(athleteId, exp);
  }
  return out;
}

export interface QuestRosterEntry {
  athleteId: string;
  name: string;
  progress: QuestProgress;
}

export interface QuestRoster {
  quest: QuestDef;
  status: QuestStatus;
  /** Everyone who appeared on a roster inside the window, best progress first. */
  entries: QuestRosterEntry[];
  /** Days the club actually played inside the window — what a perfect-attendance
   *  quest is measured against, and useful context for the admin. */
  clubDaysInWindow: number;
}

/**
 * Who has finished one quest — the admin's "กดดูรายละเอียด" view.
 *
 * Scored the same way as everywhere else (recomputed from play history, never
 * stored), so this list and the EXP a player is credited can never disagree.
 * Works on switched-off and finished quests too: the admin needs to inspect
 * exactly those.
 *
 * Only people who appeared in the window are listed. Someone who never turned
 * up has no rows to score and would just be a wall of 0/N.
 */
export async function loadQuestRoster(
  questId: string,
  now: Date = new Date()
): Promise<QuestRoster | null> {
  const row = await prisma.quest.findUnique({ where: { id: questId } });
  if (!row) return null;
  const quest = toQuestDef(row);

  const { sessions, clubDays } = await loadQuestData([quest]);

  // Sign-ups carry a name of their own, but the athlete record is the identity
  // quests are scored on — take the most recent spelling for each.
  const names = new Map<string, string>();
  for (const s of sessions) {
    for (const su of s.signUps) if (su.athleteId) names.set(su.athleteId, su.name);
  }

  const entries: QuestRosterEntry[] = [...names].map(([athleteId, name]) => ({
    athleteId,
    name,
    progress: evaluateAthlete(athleteId, [quest], sessions, clubDays, now)[0].progress,
  }));

  // "fastest-signup" counts a placing, where 1 is the best — every other rule
  // counts upwards. Ranking it the same way would stand the list on its head.
  const lowerIsBetter = quest.kind === "fastest-signup";
  const rank = (p: QuestProgress) =>
    p.current == null ? Number.POSITIVE_INFINITY : lowerIsBetter ? p.current : -p.current;

  entries.sort(
    (a, b) =>
      Number(b.progress.completed) - Number(a.progress.completed) ||
      rank(a.progress) - rank(b.progress) ||
      a.name.localeCompare(b.name, "th")
  );

  return {
    quest,
    status: questStatus(quest, now),
    entries,
    clubDaysInWindow: clubDays.filter(
      (d) => d.getTime() >= quest.startDate.getTime() && d.getTime() < quest.endDate.getTime()
    ).length,
  };
}

/**
 * The part of a quest that belongs to a season, or null when none does.
 *
 * Per-day quests pay per qualifying day, so they are clipped at the season
 * boundary: each day pays into its own season. A one-off quest (a target over
 * the whole window, or a single payout) cannot be cut — split in two it could
 * pay twice (perfect attendance in both halves) or not at all (a 10-game
 * target met 6 + 4) — so it goes whole to the season its window ends in.
 * Until that season starts it counts in the current one, so a quest finished
 * early is never left out of every total; it moves over when the season turns
 * (the player's Level, built from every season, does not change).
 */
export function questForSeason<T extends QuestDef>(
  q: T,
  s: Season,
  now: Date = new Date(),
  seasons: Season[] = SEASONS
): T | null {
  if (!isPerDayKind(q.kind)) {
    const home = Math.min(seasonOf(new Date(q.endDate.getTime() - 1), seasons), currentSeason(now, seasons).id);
    return home === s.id ? q : null;
  }
  const start = s.start && s.start > q.startDate ? s.start : q.startDate;
  const end = s.end && s.end < q.endDate ? s.end : q.endDate;
  return start < end ? { ...q, startDate: start, endDate: end } : null;
}

/**
 * Each started season's share of the quests, scored — clipped per-day quests
 * carry only that season's days, so a list per season adds up to its EXP.
 */
export function scoreQuestsBySeason(
  athleteId: string,
  quests: QuestDef[],
  sessions: QuestSession[],
  clubDays: Date[],
  now: Date = new Date(),
  seasons: Season[] = SEASONS
): Map<SeasonId, QuestWithProgress[]> {
  const out = new Map<SeasonId, QuestWithProgress[]>();
  for (const season of startedSeasons(now, seasons)) {
    const qs = quests.map((q) => questForSeason(q, season, now, seasons)).filter((q): q is QuestDef => q != null);
    // Sessions stay unfiltered: a one-off quest assigned whole to this season
    // still reads its full window; clipped quests read only their own days.
    if (qs.length > 0) out.set(season.id, evaluateAthlete(athleteId, qs, sessions, clubDays, now));
  }
  return out;
}

/** Quest EXP per started season for one athlete, from already-loaded data. */
export function scoreQuestExpBySeason(
  athleteId: string,
  quests: QuestDef[],
  sessions: QuestSession[],
  clubDays: Date[],
  now: Date = new Date(),
  seasons: Season[] = SEASONS
): Map<SeasonId, number> {
  const out = new Map<SeasonId, number>();
  for (const [id, list] of scoreQuestsBySeason(athleteId, quests, sessions, clubDays, now, seasons)) {
    const exp = questExp(list);
    if (exp > 0) out.set(id, exp);
  }
  return out;
}

export interface PlayerQuests {
  /** Every started quest over its whole window — what the quest cards show. */
  quests: QuestWithProgress[];
  /** Each season's share, for the season's totals and the history list. */
  bySeason: Map<SeasonId, QuestWithProgress[]>;
  expBySeason: Map<SeasonId, number>;
}

/** One load (three queries) for both the quest cards and the season totals. */
export async function loadPlayerQuests(athleteId: string, now: Date = new Date()): Promise<PlayerQuests> {
  const quests = startedQuests(await loadQuests(false), now);
  if (quests.length === 0) return { quests: [], bySeason: new Map(), expBySeason: new Map() };
  const { sessions, clubDays } = await loadQuestData(quests);
  const bySeason = scoreQuestsBySeason(athleteId, quests, sessions, clubDays, now, await loadSeasons());
  const expBySeason = new Map<SeasonId, number>();
  for (const [id, list] of bySeason) {
    const exp = questExp(list);
    if (exp > 0) expBySeason.set(id, exp);
  }
  return { quests: evaluateAthlete(athleteId, quests, sessions, clubDays, now), bySeason, expBySeason };
}

export async function loadQuestExpBySeason(
  athleteId: string,
  now: Date = new Date()
): Promise<Map<SeasonId, number>> {
  return (await loadPlayerQuests(athleteId, now)).expBySeason;
}

/** loadQuestExpByAthlete, split by season — same two queries for the roster. */
export async function loadQuestExpByAthleteBySeason(
  now: Date,
  seasons: Season[]
): Promise<Map<string, Map<SeasonId, number>>> {
  const quests = startedQuests(await loadQuests(false), now);
  const out = new Map<string, Map<SeasonId, number>>();
  if (quests.length === 0) return out;
  const { sessions, clubDays } = await loadQuestData(quests);
  const athleteIds = new Set<string>();
  for (const s of sessions) for (const su of s.signUps) if (su.athleteId) athleteIds.add(su.athleteId);
  for (const athleteId of athleteIds) {
    const m = scoreQuestExpBySeason(athleteId, quests, sessions, clubDays, now, seasons);
    if (m.size > 0) out.set(athleteId, m);
  }
  return out;
}
