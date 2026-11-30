import { describe, expect, it } from "vitest";
import {
  addSeason,
  currentSeason,
  editSeason,
  hasEnded,
  inSeason,
  packSeasons,
  parseDay,
  removeSeason,
  SEASONS,
  seasonOf,
  startedSeasons,
  unpackSeasons,
  type Season,
  type SeasonEdit,
} from "./seasons";
import { buildSeasonedProgress } from "./seasonProgress";
import { questForSeason } from "./questProgress";
import { visibleSummaries } from "./missionSummary";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const ok = (r: SeasonEdit): Season[] => {
  if ("error" in r) throw new Error(r.error);
  return r.seasons;
};
const dates = (list: Season[]) =>
  list.map((s) => [s.start?.toISOString().slice(0, 10) ?? null, s.end?.toISOString().slice(0, 10) ?? null]);
const three = () => ok(addSeason(SEASONS, d("2027-03-01")));

describe("starting a season", () => {
  it("ends the running one the day before", () => {
    expect(dates(three())).toEqual([[null, "2026-11-30"], ["2026-11-30", "2027-03-01"], ["2027-03-01", null]]);
    expect(three()[2].label).toBe("Season 3");
    expect(three()[2].payWithdrawExp).toBe(true);
  });
  it("leaves the input alone", () => {
    three();
    expect(SEASONS[1].end).toBeNull();
  });
  it("cannot start on or before the season it follows", () => {
    expect(addSeason(SEASONS, d("2026-11-30"))).toHaveProperty("error");
  });
  it("after an ended season keeps the break", () => {
    const ended = ok(editSeason(SEASONS, 2, d("2026-11-30"), d("2027-02-01")));
    expect(dates(ok(addSeason(ended, d("2027-03-01"))))[1]).toEqual(["2026-11-30", "2027-02-01"]);
  });
});

describe("editing dates", () => {
  it("moves a touching neighbour on either side", () => {
    const list = ok(editSeason(three(), 2, d("2026-12-07"), d("2027-04-01")));
    expect(dates(list)).toEqual([[null, "2026-12-07"], ["2026-12-07", "2027-04-01"], ["2027-04-01", null]]);
  });
  it("rejects an end before the start, and swallowing a neighbour", () => {
    expect(editSeason(SEASONS, 2, d("2026-12-07"), d("2026-12-07"))).toHaveProperty("error");
    const bounded = ok(editSeason(three(), 3, d("2027-03-01"), d("2027-06-01")));
    expect(editSeason(bounded, 2, d("2026-11-30"), d("2027-07-01"))).toHaveProperty("error");
  });
  it("only the last season may have no end, and only the first no start", () => {
    expect(editSeason(three(), 2, d("2026-11-30"), null)).toHaveProperty("error");
    expect(editSeason(SEASONS, 2, null, null)).toHaveProperty("error");
    expect(ok(editSeason(SEASONS, 1, d("2026-01-01"), d("2026-11-30")))[0].start).toBeNull();
  });
  it("a season stretched over a break's far side overlaps and is refused", () => {
    const gap = ok(addSeason(ok(editSeason(SEASONS, 2, d("2026-11-30"), d("2027-02-01"))), d("2027-03-01")));
    expect(editSeason(gap, 2, d("2026-11-30"), d("2027-03-02"))).toHaveProperty("error");
    expect(editSeason(gap, 9, null, null)).toHaveProperty("error");
  });
});

describe("cancelling", () => {
  it("gives the previous season its open end back", () => {
    expect(dates(ok(removeSeason(three(), 3, d("2026-12-01"))))).toEqual(dates(SEASONS));
  });
  it("refuses a started season, and one that isn't last", () => {
    expect(removeSeason(three(), 3, d("2027-03-01"))).toHaveProperty("error");
    expect(removeSeason(three(), 2, d("2026-11-01"))).toHaveProperty("error");
  });
});

describe("a break between seasons", () => {
  const gap = ok(addSeason(ok(editSeason(SEASONS, 2, d("2026-11-30"), d("2027-02-01"))), d("2027-03-01")));
  it("still shows the ended season but scores nothing", () => {
    const now = new Date("2027-02-10T12:00:00+07:00");
    expect(currentSeason(now, gap).id).toBe(2);
    expect(hasEnded(gap[1], now)).toBe(true);
    expect(startedSeasons(now, gap)).toHaveLength(2);
    expect(gap.some((s) => inSeason(d("2027-02-10"), s))).toBe(false);
  });
  it("a one-off quest ending in it goes to the season before", () => {
    expect(seasonOf(d("2027-02-10"), gap)).toBe(2);
  });
  it("the last day itself still counts", () => {
    expect(hasEnded(gap[1], new Date("2027-01-31T23:59:00+07:00"))).toBe(false);
    expect(inSeason(d("2027-01-31"), gap[1])).toBe(true);
  });
});

describe("three seasons of progress", () => {
  const play = (date: string) => ({
    timeSlot: "EARLY",
    status: "CONFIRMED",
    withdrawnAt: null,
    paidAt: null,
    checkedInAt: null,
    checkedOutAt: null,
    session: { date: d(date), startTime: "19:00" },
    matchSlots: [
      { team: 1, match: { finishedAt: d(date), winnerTeam: 1, players: [{ team: 1, signUp: { athleteId: "me" } }] } },
    ],
  });
  const days = ["2026-11-20", "2026-12-02", "2027-03-03"];
  const now = new Date("2027-03-05T12:00:00+07:00");

  it("every season is kept, and Level sums them all", () => {
    const s = buildSeasonedProgress("me", days.map(play), days.map(d), new Map(), now, three());
    expect(s.seasons.map((x) => x.progress.daysPlayed)).toEqual([1, 1, 1]);
    expect(s.current.season.id).toBe(3);
    expect(s.lifetimeExp).toBe(s.seasons.reduce((n, x) => n + x.progress.exp.total, 0));
  });

  it("withdrawing from a Season 3 day before Season 3 began still costs", () => {
    const w = { ...play("2027-03-03"), status: "WITHDRAWN", withdrawnAt: new Date("2027-02-25T10:00:00+07:00"), matchSlots: [] };
    const s = buildSeasonedProgress("me", [w], days.map(d), new Map(), now, three());
    expect(s.current.progress.exp.withdrawPenalty).toBe(-100);
  });

  it("a one-off quest goes to the season it ends in", () => {
    const q = { id: "q", title: "", icon: "", kind: "GAMES_COUNT", startDate: d("2027-02-20"), endDate: d("2027-03-10"), target: 1, expReward: 1, active: true };
    const home = three().filter((s) => questForSeason(q as never, s, now, three()) != null);
    expect(home.map((s) => s.id)).toEqual([3]);
  });
});

describe("helpers", () => {
  it("parses real days only", () => {
    expect(parseDay("2027-02-28")?.toISOString()).toBe("2027-02-28T00:00:00.000Z");
    for (const v of ["2027-02-30", "1/2/2027", "", null, 5]) expect(parseDay(v)).toBeNull();
  });
  it("packs and unpacks the windows", () => {
    expect(dates(unpackSeasons(packSeasons(three())))).toEqual(dates(three()));
  });
  it("players see opened summaries; admins also every ended season", () => {
    const list = three().map((s) => ({ ...s, summaryOpen: s.id === 1 }));
    const now = new Date("2027-03-05T12:00:00+07:00");
    expect(visibleSummaries(list, false, now).map((s) => s.id)).toEqual([1]);
    expect(visibleSummaries(list, true, now).map((s) => s.id)).toEqual([2, 1]);
  });
});
