import { computeStreaks } from "./streaks";

/** One day the player actually played, in the shape the EXP engine needs. */
export interface DayPlayed {
  date: Date;
  games: number;
  wins: number;
  /** Distinct teammates that day (athlete ids). */
  partnerIds: string[];
}

export interface ExpBreakdown {
  total: number;
  attendance: number;
  games: number;
  wins: number;
  streakBonus: number;
  newPartnerBonus: number;
  /** EXP from earned achievements — see RARITY_EXP in achievementRarity.ts. */
  badges: number;
  /** Season 2 on: bills paid before midnight of the play day. */
  onTimePay: number;
  /** Season 2 on: play days withdrawn from — zero or negative. */
  withdrawPenalty: number;
}

/** One play-day's EXP, split by source — for the player's points-history page. */
export interface DayExp {
  date: Date;
  games: number;
  wins: number;
  attendance: number;
  gamesExp: number;
  winsExp: number;
  streakBonus: number;
  newPartnerBonus: number;
  /** Season 2 on: this day's bill was paid before midnight. */
  onTimePay: number;
  /** Season 2 on: withdrew from this day — zero or negative. A withdrawn day
   *  has a row of its own even though nothing was played. */
  withdrawPenalty: number;
  total: number;
}

/**
 * A per-day EXP change that isn't about playing: Season 2's bill and
 * withdrawal rules. Worked out from sign-ups by buildPlayerProgress.
 */
export interface DayAdjustment {
  date: Date;
  onTimePay: number;
  /** Zero or negative. */
  withdrawPenalty: number;
}

/**
 * Exported so the rules shown to players are generated from the same numbers
 * the engine scores with — a hand-written rules list drifts out of date the
 * moment any of these move, which is exactly what happened to the club's first
 * announcement (it still promised EXP for checking out, months after that was
 * removed).
 */
export const EXP_RATES = {
  perDay: 100,
  perGame: 20,
  perWin: 10,
  streakBonus: 25,
  /** Bonus stops growing past this many consecutive club days. */
  streakCapDays: 4,
  newPartnerBonus: 15,
  /** Only this many new partners in a day earn the bonus. */
  newPartnerDailyCap: 3,
  /** …and only this many across a whole week, Monday to Sunday. */
  newPartnerWeeklyCap: 6,
  /** Season 2 on: taken off for each play day the player withdrew from. */
  withdrawPenalty: 100,
  /** Season 2 on: each bill paid before midnight of the play day. */
  onTimePay: 50,
} as const;

const PER_DAY = EXP_RATES.perDay;
const PER_GAME = EXP_RATES.perGame;
const PER_WIN = EXP_RATES.perWin;
const STREAK_BONUS = EXP_RATES.streakBonus;
const STREAK_BONUS_CAP_DAYS = EXP_RATES.streakCapDays;
const NEW_PARTNER_BONUS = EXP_RATES.newPartnerBonus;
const NEW_PARTNER_DAILY_CAP = EXP_RATES.newPartnerDailyCap;
const NEW_PARTNER_WEEKLY_CAP = EXP_RATES.newPartnerWeeklyCap;

/**
 * Monday's date for the week a play-day falls in, as yyyy-mm-dd.
 *
 * Monday-based because the club's week runs Monday and Wednesday — a
 * Sunday-based week would split those two into different weeks. Session dates
 * are stored at UTC midnight of the intended local date, so this stays in UTC.
 */
function weekStartKey(date: Date): string {
  const d = new Date(date.getTime());
  const mondayOffset = (d.getUTCDay() + 6) % 7; // Mon = 0
  d.setUTCDate(d.getUTCDate() - mondayOffset);
  return d.toISOString().slice(0, 10);
}

// Checking out deliberately earns nothing: only the admin can do it (the
// endpoint is admin-only, there is no player-facing control), so paying for it
// would hand out EXP for someone else's action and penalise players on days the
// admin didn't get round to it.

/**
 * `days` must be this player's played days, ascending. `clubPlayDates` is every
 * date, across ALL players, that had at least one finished game — streaks are
 * measured against that shared calendar, so a club day the player missed
 * breaks it, not just a calendar gap.
 *
 * `badgeExp` is the total for achievements already earned. It's passed in
 * rather than computed here because achievements depend only on play history,
 * never on EXP, so the caller works them out first and hands over the sum —
 * which keeps this function free of any dependency on the badge list.
 */
/**
 * Per-day EXP, in the order given (must be ascending — the streak and the
 * new-partner caps are stateful across days). `computeExp` is just the sum of
 * these plus badges, so the history page and the totals can never disagree.
 */
export function expByDay(
  days: DayPlayed[],
  clubPlayDates: Date[],
  adjustments: DayAdjustment[] = []
): DayExp[] {
  const streaks = computeStreaks(
    days.map((d) => d.date),
    clubPlayDates
  );
  const seenPartners = new Set<string>();
  /** week-start key -> new partners already paid for that week. */
  const newPartnersByWeek = new Map<string, number>();

  const played = days.map((day, i): DayExp => {
    const attendance = PER_DAY;
    const gamesExp = day.games * PER_GAME;
    const winsExp = day.wins * PER_WIN;

    let streakBonus = 0;
    const streak = streaks[i];
    if (streak > 1) {
      streakBonus = STREAK_BONUS * Math.min(streak - 1, STREAK_BONUS_CAP_DAYS);
    }

    // Two caps: per day, and per Monday-to-Sunday week. Someone met past a cap
    // still counts as met — they don't come back around as "new" on a later
    // day, so the caps limit the reward rather than deferring it.
    const week = weekStartKey(day.date);
    let newToday = 0;
    let paidThisWeek = newPartnersByWeek.get(week) ?? 0;
    let newPartnerBonus = 0;
    for (const pid of day.partnerIds) {
      if (seenPartners.has(pid)) continue;
      seenPartners.add(pid);
      if (newToday < NEW_PARTNER_DAILY_CAP && paidThisWeek < NEW_PARTNER_WEEKLY_CAP) {
        newPartnerBonus += NEW_PARTNER_BONUS;
        newToday++;
        paidThisWeek++;
      }
    }
    newPartnersByWeek.set(week, paidThisWeek);

    return {
      date: day.date,
      games: day.games,
      wins: day.wins,
      attendance,
      gamesExp,
      winsExp,
      streakBonus,
      newPartnerBonus,
      onTimePay: 0,
      withdrawPenalty: 0,
      total: attendance + gamesExp + winsExp + streakBonus + newPartnerBonus,
    };
  });
  if (adjustments.length === 0) return played;

  // Fold the bill/withdrawal changes into their day, adding a day for one with
  // no game (a withdrawal, or a bill paid with nothing played).
  const byDate = new Map(played.map((d) => [d.date.toISOString().slice(0, 10), d]));
  for (const a of adjustments) {
    const key = a.date.toISOString().slice(0, 10);
    let d = byDate.get(key);
    if (!d) {
      d = {
        date: a.date,
        games: 0,
        wins: 0,
        attendance: 0,
        gamesExp: 0,
        winsExp: 0,
        streakBonus: 0,
        newPartnerBonus: 0,
        onTimePay: 0,
        withdrawPenalty: 0,
        total: 0,
      };
      byDate.set(key, d);
    }
    d.onTimePay += a.onTimePay;
    d.withdrawPenalty += a.withdrawPenalty;
    d.total += a.onTimePay + a.withdrawPenalty;
  }
  return [...byDate.values()].sort((a, b) => a.date.getTime() - b.date.getTime());
}

export function computeExp(
  days: DayPlayed[],
  clubPlayDates: Date[],
  badgeExp = 0,
  adjustments: DayAdjustment[] = []
): ExpBreakdown {
  const b: ExpBreakdown = {
    total: 0,
    attendance: 0,
    games: 0,
    wins: 0,
    streakBonus: 0,
    newPartnerBonus: 0,
    badges: badgeExp,
    onTimePay: 0,
    withdrawPenalty: 0,
  };

  for (const d of expByDay(days, clubPlayDates, adjustments)) {
    b.attendance += d.attendance;
    b.games += d.gamesExp;
    b.wins += d.winsExp;
    b.streakBonus += d.streakBonus;
    b.newPartnerBonus += d.newPartnerBonus;
    b.onTimePay += d.onTimePay;
    b.withdrawPenalty += d.withdrawPenalty;
  }

  // Can go below 0: withdrawing before earning anything shows as −100 at once.
  // It used to be floored at 0, which hid the penalty until the player next
  // played (Frong and Bus, 2 Dec 2026). Level is protected where it's built
  // instead — see buildSeasonedProgress.
  b.total =
    b.attendance +
    b.games +
    b.wins +
    b.streakBonus +
    b.newPartnerBonus +
    b.badges +
    b.onTimePay +
    b.withdrawPenalty;
  return b;
}
