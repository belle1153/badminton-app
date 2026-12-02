import { describe, expect, it } from "vitest";
import { buildPlayerProgress, paidBeforeMidnight, type ProgressSignUp } from "./playerProgress";
import { buildSeasonedProgress } from "./seasonProgress";
import { levelProgress } from "./levels";

const ME = "me";
const d = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** One sign-up on `date` with `games` finished games partnered with `partner`, won when `won`. */
function day(date: string, games: number, partner = "p1", won = true): ProgressSignUp {
  const at = d(date);
  return {
    timeSlot: "EARLY",
    paidAt: null,
    session: { date: at },
    matchSlots: Array.from({ length: games }, (_, i) => ({
      team: 1,
      match: {
        finishedAt: new Date(at.getTime() + (13 + i) * 3_600_000),
        winnerTeam: won ? 1 : 2,
        players: [
          { team: 1, signUp: { athleteId: ME } },
          { team: 1, signUp: { athleteId: partner } },
          { team: 2, signUp: { athleteId: "x" } },
          { team: 2, signUp: { athleteId: "y" } },
        ],
      },
    })),
  };
}

const ids = (p: { achievements: { id: string; earned: boolean }[] }) =>
  p.achievements.filter((a) => a.earned).map((a) => a.id);

describe("buildSeasonedProgress", () => {
  it("before Season 2 matches the all-time progress exactly", () => {
    const signUps = [day("2026-11-23", 3), day("2026-11-25", 2)];
    const club = [d("2026-11-23"), d("2026-11-25")];
    const all = buildPlayerProgress(ME, signUps, club, 40);
    const s = buildSeasonedProgress(ME, signUps, club, new Map([[1, 40]]), new Date("2026-11-29T12:00:00+07:00"));
    expect(s.seasons).toHaveLength(1);
    expect(s.current.season.id).toBe(1);
    expect(s.lifetimeExp).toBe(all.exp.total);
    expect(s.level).toEqual(all.level);
    expect(s.current.progress.exp).toEqual(all.exp);
  });

  it("splits at 30 Nov: lifetime level, fresh streak, coins re-earnable, no founding coin", () => {
    const signUps = [day("2026-11-23", 3), day("2026-11-25", 2), day("2026-12-02", 2)];
    const club = [d("2026-11-23"), d("2026-11-25"), d("2026-12-02")];
    const s = buildSeasonedProgress(ME, signUps, club, new Map(), new Date("2026-12-03T12:00:00+07:00"));
    const [s1, s2] = s.seasons;
    expect(s.seasons).toHaveLength(2);
    expect(s.current.season.id).toBe(2);
    expect(s.lifetimeExp).toBe(s1.progress.exp.total + s2.progress.exp.total);
    expect(s.level.level).toBe(levelProgress(s.lifetimeExp).level);
    // SS2's only day is the first of the season: no streak carried over.
    expect(s2.progress.exp.streakBonus).toBe(0);
    expect(s1.progress.exp.streakBonus).toBeGreaterThan(0);
    expect(ids(s1.progress)).toContain("first-game");
    expect(ids(s2.progress)).toContain("first-game");
    expect(ids(s1.progress)).toContain("founding-member");
    expect(s2.progress.achievements.map((a) => a.id)).not.toContain("founding-member");
  });

  it("a player with no Season 2 play starts at zero", () => {
    const signUps = [day("2026-11-23", 3)];
    const club = [d("2026-11-23"), d("2026-12-02")];
    const s = buildSeasonedProgress(ME, signUps, club, new Map([[1, 50]]), new Date("2026-12-03T12:00:00+07:00"));
    expect(s.current.progress.exp.total).toBe(0);
    expect(s.current.progress.achievements.every((a) => !a.earned)).toBe(true);
    expect(s.lifetimeExp).toBe(s.seasons[0].progress.exp.total);
    expect(s.seasons[0].progress.exp.total).toBeGreaterThan(50);
  });

  it("quest EXP goes to its own season", () => {
    const signUps = [day("2026-11-23", 1), day("2026-12-02", 1)];
    const club = [d("2026-11-23"), d("2026-12-02")];
    const base = buildSeasonedProgress(ME, signUps, club, new Map(), new Date("2026-12-03T12:00:00+07:00"));
    const s = buildSeasonedProgress(ME, signUps, club, new Map([[1, 30], [2, 70]]), new Date("2026-12-03T12:00:00+07:00"));
    expect(s.seasons[0].progress.exp.total - base.seasons[0].progress.exp.total).toBe(30);
    expect(s.seasons[1].progress.exp.total - base.seasons[1].progress.exp.total).toBe(70);
  });
});

/** ICT clock time as a Date. */
const ict = (iso: string) => new Date(`${iso}+07:00`);
const AFTER_S2 = new Date("2026-12-10T12:00:00+07:00");

/** A day played and checked out, paid at `paidAt`. */
const paidDay = (date: string, paidAt: Date | null): ProgressSignUp => ({
  ...day(date, 2),
  checkedInAt: ict(`${date}T19:00:00`),
  checkedOutAt: ict(`${date}T22:00:00`),
  paidAt,
});

/** A sign-up withdrawn at `at`. */
const withdrawn = (date: string, at: Date): ProgressSignUp => ({
  ...day(date, 0),
  status: "WITHDRAWN",
  withdrawnAt: at,
});

describe("Season 2 bill and withdrawal EXP", () => {
  it("before midnight means 23:59 on the play day, not 00:00 after it", () => {
    expect(paidBeforeMidnight(ict("2026-12-02T23:59:00"), d("2026-12-02"))).toBe(true);
    expect(paidBeforeMidnight(ict("2026-12-03T00:00:00"), d("2026-12-02"))).toBe(false);
    expect(paidBeforeMidnight(null, d("2026-12-02"))).toBe(false);
  });

  it("+50 for a bill paid before midnight, nothing for one paid later", () => {
    const club = [d("2026-12-02"), d("2026-12-07")];
    const s = buildSeasonedProgress(
      ME,
      [paidDay("2026-12-02", ict("2026-12-02T22:30:00")), paidDay("2026-12-07", ict("2026-12-08T09:00:00"))],
      club,
      new Map(),
      AFTER_S2
    );
    const exp = s.current.progress.exp;
    expect(exp.onTimePay).toBe(50);
    const days = s.current.progress.expDays;
    expect(days.map((x) => x.onTimePay)).toEqual([50, 0]);
  });

  it("a no-show paying the fine earns nothing", () => {
    const noShow = { ...day("2026-12-02", 0), paidAt: ict("2026-12-02T20:00:00") };
    const s = buildSeasonedProgress(ME, [noShow], [d("2026-12-02")], new Map(), AFTER_S2);
    expect(s.current.progress.exp.onTimePay).toBe(0);
  });

  it("−100 per day withdrawn from, shown as a day of its own", () => {
    const s = buildSeasonedProgress(
      ME,
      [paidDay("2026-12-02", null), withdrawn("2026-12-07", ict("2026-12-06T10:00:00"))],
      [d("2026-12-02")],
      new Map(),
      AFTER_S2
    );
    const p = s.current.progress;
    expect(p.exp.withdrawPenalty).toBe(-100);
    const played = buildSeasonedProgress(ME, [paidDay("2026-12-02", null)], [d("2026-12-02")], new Map(), AFTER_S2);
    expect(p.exp.total).toBe(played.current.progress.exp.total - 100);
    const wDay = p.expDays.find((x) => x.date.getTime() === d("2026-12-07").getTime())!;
    expect(wDay).toMatchObject({ games: 0, attendance: 0, withdrawPenalty: -100, total: -100 });
  });

  it("no penalty when they signed back up for that day", () => {
    const s = buildSeasonedProgress(
      ME,
      [withdrawn("2026-12-02", ict("2026-12-01T10:00:00")), paidDay("2026-12-02", null)],
      [d("2026-12-02")],
      new Map(),
      AFTER_S2
    );
    expect(s.current.progress.exp.withdrawPenalty).toBe(0);
  });

  it("withdrawals made before Season 2 began don't count", () => {
    const s = buildSeasonedProgress(
      ME,
      [paidDay("2026-12-02", null), withdrawn("2026-11-30", ict("2026-11-29T21:00:00"))],
      [d("2026-12-02")],
      new Map(),
      AFTER_S2
    );
    expect(s.current.progress.exp.withdrawPenalty).toBe(0);
    const late = buildSeasonedProgress(
      ME,
      [paidDay("2026-12-02", null), withdrawn("2026-11-30", ict("2026-11-30T08:00:00"))],
      [d("2026-12-02")],
      new Map(),
      AFTER_S2
    );
    expect(late.current.progress.exp.withdrawPenalty).toBe(-100);
  });

  it("withdrawing before playing shows −100 at once, but Level from Season 1 is safe", () => {
    // Frong and Bus on 2 Dec: withdrew with nothing earned yet. The penalty
    // must show now (it used to be floored to 0 and looked like it was missed).
    const s = buildSeasonedProgress(
      ME,
      [day("2026-11-23", 3), withdrawn("2026-12-02", ict("2026-12-01T08:03:00"))],
      [d("2026-11-23")],
      new Map(),
      AFTER_S2
    );
    expect(s.current.progress.exp.withdrawPenalty).toBe(-100);
    expect(s.current.progress.exp.total).toBe(-100);
    // Level is built from each season floored at 0: it never drops below where
    // the season started.
    expect(s.lifetimeExp).toBe(s.seasons[0].progress.exp.total);
    expect(s.current.progress.level.level).toBe(1);
  });

  it("the −100 still comes off once they play", () => {
    const s = buildSeasonedProgress(
      ME,
      [withdrawn("2026-12-02", ict("2026-12-01T08:03:00")), paidDay("2026-12-07", null)],
      [d("2026-12-07")],
      new Map(),
      AFTER_S2
    );
    const played = buildSeasonedProgress(ME, [paidDay("2026-12-07", null)], [d("2026-12-07")], new Map(), AFTER_S2);
    expect(s.current.progress.exp.total).toBe(played.current.progress.exp.total - 100);
  });

  it("Season 1 has neither rule", () => {
    const s = buildSeasonedProgress(
      ME,
      [paidDay("2026-11-23", ict("2026-11-23T21:00:00")), withdrawn("2026-11-25", ict("2026-11-24T10:00:00"))],
      [d("2026-11-23")],
      new Map(),
      AFTER_S2
    );
    expect(s.seasons[0].progress.exp.onTimePay).toBe(0);
    expect(s.seasons[0].progress.exp.withdrawPenalty).toBe(0);
  });
});
