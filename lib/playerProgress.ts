import { prisma } from "@/lib/db";
import {
  computeExp,
  expByDay,
  EXP_RATES,
  type DayAdjustment,
  type DayPlayed,
  type DayExp,
  type ExpBreakdown,
} from "@/lib/exp";
import { levelProgress, type LevelProgress } from "@/lib/levels";
import { longestStreak } from "@/lib/streaks";
import { computeAchievements, type Achievement } from "@/lib/achievements";
import { expForBadge } from "@/lib/achievementRarity";
import { blockStart } from "@/lib/billing";
import { longestWinRun, hoursOnCourt } from "@/lib/dayStats";

/** How many of the club's first play-days count as "รุ่นบุกเบิก". */
const FOUNDING_WINDOW = 4;
/** Hours on court that make a day count toward the อึด badges. */
const LONG_DAY_HOURS = 3;

/**
 * Paying is "on time" if it lands by noon the day after play (Monday play →
 * Tuesday 12:00, Wednesday → Thursday 12:00). Session dates are stored at UTC
 * midnight of the local play day and 12:00 ICT is 05:00 UTC, so the cutoff is
 * +29h. Drives the จ่ายตรงเวลา badge family.
 */
const ON_TIME_CUTOFF_MS = 29 * 3_600_000;
function paidOnTime(paidAt: Date | null, sessionDate: Date): boolean {
  return paidAt != null && paidAt.getTime() <= sessionDate.getTime() + ON_TIME_CUTOFF_MS;
}

/**
 * The Season 2 +50 EXP is stricter than the badge: paid before midnight of the
 * play day itself (00:00 ICT the next day = date + 17h, as dates are stored at
 * UTC midnight). Exported for its test.
 */
const BEFORE_MIDNIGHT_MS = 17 * 3_600_000;
export function paidBeforeMidnight(paidAt: Date | null, sessionDate: Date): boolean {
  return paidAt != null && paidAt.getTime() < sessionDate.getTime() + BEFORE_MIDNIGHT_MS;
}

export interface PlayerProgress {
  exp: ExpBreakdown;
  level: LevelProgress;
  achievements: Achievement[];
  longestStreakDays: number;
  daysPlayed: number;
  gamesPlayed: number;
  /** Per-play-day EXP, ascending — the points-history timeline. */
  expDays: DayExp[];
}

/**
 * The sign-up shape both callers select — one player's rows for a profile, or
 * everybody's for the leaderboard.
 */
export interface ProgressSignUp {
  timeSlot: string;
  /** WITHDRAWN rows count only toward the Season 2 withdrawal penalty; missing
   *  = an active sign-up. */
  status?: string;
  withdrawnAt?: Date | null;
  /** Both null = a no-show, whose bill earns no on-time EXP. */
  checkedInAt?: Date | null;
  checkedOutAt?: Date | null;
  /** When the admin marked this bill collected — drives the จ่ายตรงเวลา badge. */
  paidAt: Date | null;
  /** startTime moves the block start (and so hours-on-court) on a non-19:00
   *  day; missing = 19:00. */
  session: { date: Date; startTime?: string | null };
  matchSlots: {
    team: number;
    match: {
      finishedAt: Date | null;
      winnerTeam: number | null;
      players: { team: number; signUp: { athleteId: string | null } }[];
    };
  }[];
}

/**
 * Everything gamified about one player, from their sign-ups.
 *
 * Shared by the profile and the leaderboard so the two can never disagree about
 * someone's EXP — the leaderboard used to compute a bare total of its own,
 * which stopped matching the profile the moment badges started paying EXP.
 *
 * Nothing is stored: the admin can edit a result, delete a game, or swap a
 * player out of a finished game, so a persisted counter would drift from the
 * truth permanently. This recomputes on every read.
 */
export function buildPlayerProgress(
  athleteId: string,
  signUps: ProgressSignUp[],
  clubDays: Date[],
  /** EXP from completed quests — supplied by the caller, since quests live in
   *  their own table and are evaluated separately. */
  questExp = 0,
  /** How many of `clubDays`' first days count as รุ่นบุกเบิก. A later season
   *  passes 0: its first days are not the club's first days.
   *  `payWithdrawFrom` switches on Season 2's bill/withdrawal EXP; only
   *  withdrawals made from that instant on cost EXP. */
  opts: { foundingWindow?: number; payWithdrawFrom?: Date | null } = {}
): PlayerProgress {
  const all = signUps;
  signUps = all.filter((s) => s.status !== "WITHDRAWN");

  const foundingDates = new Set(
    clubDays
      .slice(0, opts.foundingWindow ?? FOUNDING_WINDOW)
      .map((d) => d.toISOString().slice(0, 10))
  );

  // One entry per session the player actually finished a game in.
  type DayEntry = DayPlayed & {
    draws: number;
    /** Per-game outcomes, for the within-a-day win-streak badge. */
    results: { finishedAt: Date; won: boolean }[];
    /** Start of the block they signed up for, for the hours-on-court badges. */
    blockStartAt: Date;
    lastFinishedAt: Date | null;
  };
  const byDate = new Map<string, DayEntry>();
  const gamesPerPartner = new Map<string, number>();
  let isFoundingMember = false;

  for (const s of signUps) {
    const dateKey = s.session.date.toISOString().slice(0, 10);

    for (const slot of s.matchSlots) {
      const m = slot.match;
      if (!m.finishedAt) continue;

      let entry = byDate.get(dateKey);
      if (!entry) {
        entry = {
          date: s.session.date,
          games: 0,
          wins: 0,
          partnerIds: [],
          draws: 0,
          results: [],
          blockStartAt: blockStart(s.session.date, s.timeSlot as "EARLY" | "LATE", s.session.startTime),
          lastFinishedAt: null,
        };
        byDate.set(dateKey, entry);
      }

      entry.games++;
      const won = m.winnerTeam != null && m.winnerTeam === slot.team;
      if (m.winnerTeam == null) entry.draws++;
      else if (won) entry.wins++;

      entry.results.push({ finishedAt: m.finishedAt, won });
      if (!entry.lastFinishedAt || m.finishedAt > entry.lastFinishedAt) {
        entry.lastFinishedAt = m.finishedAt;
      }

      for (const p of m.players) {
        if (p.team !== slot.team) continue;
        const pid = p.signUp.athleteId;
        if (!pid || pid === athleteId) continue;
        if (!entry.partnerIds.includes(pid)) entry.partnerIds.push(pid);
        gamesPerPartner.set(pid, (gamesPerPartner.get(pid) ?? 0) + 1);
      }

      if (foundingDates.has(dateKey)) isFoundingMember = true;
    }
  }

  const days = [...byDate.values()].sort((a, b) => a.date.getTime() - b.date.getTime());
  const streakDays = longestStreak(
    days.map((d) => d.date),
    clubDays
  );

  const partnerIds = new Set(days.flatMap((d) => d.partnerIds));
  const dayHours = days.map((d) =>
    d.lastFinishedAt ? hoursOnCourt(d.blockStartAt, d.lastFinishedAt) : 0
  );
  const gamesPlayed = days.reduce((n, d) => n + d.games, 0);
  // Counted over every sign-up (a no-show still has a bill to pay on time), not
  // just days with a finished game.
  const onTimePayments = signUps.filter((s) => paidOnTime(s.paidAt, s.session.date)).length;

  const achievements = computeAchievements({
    gamesPlayed,
    wins: days.reduce((n, d) => n + d.wins, 0),
    draws: days.reduce((n, d) => n + d.draws, 0),
    daysPlayed: days.length,
    longestStreakDays: streakDays,
    distinctPartners: partnerIds.size,
    bestDayGames: days.reduce((n, d) => Math.max(n, d.games), 0),
    bestPartnerGames: Math.max(0, ...gamesPerPartner.values()),
    bestDayHours: Math.max(0, ...dayHours),
    longDays: dayHours.filter((h) => h >= LONG_DAY_HOURS).length,
    bestDayPartners: days.reduce((n, d) => Math.max(n, d.partnerIds.length), 0),
    bestDayWinStreak: days.reduce((n, d) => Math.max(n, longestWinRun(d.results)), 0),
    onTimePayments,
    isFoundingMember,
  });

  // Achievements are worked out first: they depend only on play history, never
  // on EXP, so their reward can be folded into the total before levelling.
  const badgeExp = achievements
    .filter((a) => a.earned)
    .reduce((n, a) => n + expForBadge(a.target), 0);

  const adjustments = opts.payWithdrawFrom
    ? payWithdrawAdjustments(all, signUps, opts.payWithdrawFrom)
    : [];
  const exp = computeExp(days, clubDays, badgeExp + questExp, adjustments);

  return {
    exp,
    level: levelProgress(Math.max(0, exp.total)),
    achievements,
    longestStreakDays: streakDays,
    daysPlayed: days.length,
    gamesPlayed,
    expDays: expByDay(days, clubDays, adjustments),
  };
}

/**
 * Season 2's bill and withdrawal EXP, per day.
 *
 * Withdrawing costs once per play day, and only if the player didn't end up on
 * that day's list after all — withdrawing and signing straight back up, or the
 * admin clearing a duplicate entry, means they're still coming. Withdrawals
 * from before the rule began are not counted.
 *
 * Paying earns for every bill paid before midnight except a no-show's fine, so
 * not turning up never scores better than withdrawing.
 */
function payWithdrawAdjustments(
  all: ProgressSignUp[],
  active: ProgressSignUp[],
  from: Date
): DayAdjustment[] {
  const dayKey = (s: ProgressSignUp) => s.session.date.toISOString().slice(0, 10);
  const out: DayAdjustment[] = [];

  const activeDays = new Set(active.map(dayKey));
  const withdrawnDays = new Map<string, Date>();
  for (const s of all) {
    if (s.status !== "WITHDRAWN" || activeDays.has(dayKey(s))) continue;
    if (!s.withdrawnAt || s.withdrawnAt.getTime() < from.getTime()) continue;
    withdrawnDays.set(dayKey(s), s.session.date);
  }
  for (const date of withdrawnDays.values()) {
    out.push({ date, onTimePay: 0, withdrawPenalty: -EXP_RATES.withdrawPenalty });
  }

  for (const s of active) {
    const noShow = s.checkedInAt == null && s.checkedOutAt == null;
    if (noShow || !paidBeforeMidnight(s.paidAt, s.session.date)) continue;
    out.push({ date: s.session.date, onTimePay: EXP_RATES.onTimePay, withdrawPenalty: 0 });
  }
  return out;
}

/** Every session date that produced at least one finished game — the club's own
 *  calendar, which streaks are measured against. */
export function loadClubPlayDays(): Promise<Date[]> {
  return prisma.session
    .findMany({
      where: { matches: { some: { finishedAt: { not: null } } } },
      select: { date: true },
      orderBy: { date: "asc" },
    })
    .then((rows) => rows.map((r) => r.date));
}

/** What both callers need to select for buildPlayerProgress to work. */
export const PROGRESS_SIGNUP_SELECT = {
  timeSlot: true,
  paidAt: true,
  status: true,
  withdrawnAt: true,
  checkedInAt: true,
  checkedOutAt: true,
  session: { select: { date: true, startTime: true } },
  matchSlots: {
    select: {
      team: true,
      match: {
        select: {
          finishedAt: true,
          winnerTeam: true,
          players: { select: { team: true, signUp: { select: { athleteId: true } } } },
        },
      },
    },
  },
} as const;

export async function loadPlayerProgress(
  athleteId: string,
  questExp = 0
): Promise<PlayerProgress> {
  const [signUps, clubDays] = await Promise.all([
    prisma.signUp.findMany({
      where: { athleteId, status: { not: "WITHDRAWN" } },
      select: PROGRESS_SIGNUP_SELECT,
    }),
    loadClubPlayDays(),
  ]);

  return buildPlayerProgress(athleteId, signUps, clubDays, questExp);
}
