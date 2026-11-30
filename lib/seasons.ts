/**
 * มิชชั่นโคตรตึง seasons. EXP and coins count per season; Level is lifetime.
 *
 * Seasons are windows over play dates: nothing is reset in the database, every
 * number is recomputed from history filtered to a window. The admin edits the
 * windows on the Season page (lib/seasonStore.ts loads them); this file is the
 * date rules, free of the database.
 *
 * Session dates are stored at UTC midnight of the local play day, so windows
 * are UTC midnights of the Thai calendar date.
 *
 * Seasons are always listed oldest first, with ids rising in the same order.
 */
import { DEFAULT_THEME } from "@/lib/seasonThemes";

export type SeasonId = number;

export interface Season {
  id: SeasonId;
  label: string;
  /** Inclusive; null = from the beginning (the first season only). */
  start: Date | null;
  /** Exclusive; null = no end set (the last season only). */
  end: Date | null;
  /** Season 2 on: −100 EXP per play day withdrawn from, +50 per bill paid
   *  before midnight of the play day (see EXP_RATES). Season 1 never had them,
   *  so its totals — and the Season 1 hall of fame — stay as they were. */
  payWithdrawExp: boolean;
  /** Players can see this season's summary page. */
  summaryOpen: boolean;
  /** Colour palette, a key in lib/seasonThemes.ts. */
  theme: string;
}

export const SEASON_2_START = new Date(Date.UTC(2026, 10, 30));

/** When the bill/withdrawal rule began: 00:00 ICT, 30 Nov 2026. Fixed — moving
 *  a season's dates must not charge withdrawals made before the rule existed. */
export const PAY_WITHDRAW_FROM = new Date(SEASON_2_START.getTime() - 7 * 3_600_000);

export function makeSeason(id: SeasonId, start: Date | null, end: Date | null, summaryOpen = false, theme = DEFAULT_THEME): Season {
  return { id, label: `Season ${id}`, start, end, payWithdrawExp: id >= 2, summaryOpen, theme };
}

/** The seasons as they were before the admin page existed: what the app uses
 *  when the season table isn't there yet. */
export const SEASONS: Season[] = [makeSeason(1, null, SEASON_2_START), makeSeason(2, SEASON_2_START, null)];

export function inSeason(date: Date, s: Season): boolean {
  const t = date.getTime();
  return (s.start == null || t >= s.start.getTime()) && (s.end == null || t < s.end.getTime());
}

/** The season a date belongs to: the last one begun by then. A date after a
 *  season ended and before the next begins still reads as the one that ended
 *  (but `inSeason` is false for it, so playing that day scores nothing). */
export function seasonOf(date: Date, seasons: Season[] = SEASONS): SeasonId {
  const begun = seasons.filter((s) => s.start == null || s.start.getTime() <= date.getTime());
  return (begun[begun.length - 1] ?? seasons[0]).id;
}

/** The Thai calendar day of `now` (UTC+7), as UTC midnight like session dates. */
export function thaiDay(now: Date = new Date()): Date {
  const local = new Date(now.getTime() + 7 * 3_600_000);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
}

export function currentSeason(now: Date = new Date(), seasons: Season[] = SEASONS): Season {
  const id = seasonOf(thaiDay(now), seasons);
  return seasons.find((s) => s.id === id)!;
}

/** Seasons that have begun by `now`, oldest first. */
export function startedSeasons(now: Date = new Date(), seasons: Season[] = SEASONS): Season[] {
  const cur = currentSeason(now, seasons).id;
  return seasons.filter((s) => s.id <= cur);
}

export function hasEnded(s: Season, now: Date = new Date()): boolean {
  return s.end != null && s.end.getTime() <= thaiDay(now).getTime();
}

/** "30 พ.ย. 2569" for a UTC-midnight date. */
export function thaiSeasonDate(d: Date): string {
  return d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** The last day that counts, for an exclusive end. */
export function lastDay(end: Date): Date {
  return new Date(end.getTime() - 86_400_000);
}

/** "YYYY-MM-DD" → UTC midnight; null for anything that isn't a real date. */
export function parseDay(v: unknown): Date | null {
  if (typeof v !== "string" || !/^20\d\d-\d\d-\d\d$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? d : null;
}

// ---- Admin edits. Pure: take the list, return the new list or a Thai error. ----

export type SeasonEdit = { seasons: Season[] } | { error: string };

/** Windows must run in order, each at least a day, without overlapping. */
export function seasonError(seasons: Season[]): string | null {
  for (let i = 0; i < seasons.length; i++) {
    const s = seasons[i];
    const prev = seasons[i - 1];
    if (prev && !s.start) return `${s.label} ต้องมีวันเริ่ม`;
    if (s.start && s.end && s.end.getTime() <= s.start.getTime()) return `${s.label} วันจบต้องไม่อยู่ก่อนวันเริ่ม`;
    if (prev && (!prev.end || prev.end.getTime() > s.start!.getTime())) return `${s.label} ทับกับ ${prev.label}`;
  }
  return null;
}

/**
 * Moves a season's dates. `end` is exclusive, null = no end set. A neighbour
 * that touches the season moves with it, so shifting a boundary never leaves
 * days that count for nobody; a break left on purpose stays a break.
 */
export function editSeason(seasons: Season[], id: SeasonId, start: Date | null, end: Date | null): SeasonEdit {
  const i = seasons.findIndex((s) => s.id === id);
  if (i < 0) return { error: "ไม่พบ Season นี้" };
  const out = seasons.map((s) => ({ ...s }));
  const old = seasons[i];
  const prev = out[i - 1];
  const next = out[i + 1];
  if (next && !end) return { error: `มี ${next.label} ต่อแล้ว ต้องใส่วันจบ` };
  out[i].start = i === 0 ? null : start;
  out[i].end = end;
  if (prev && start && prev.end?.getTime() === old.start?.getTime()) prev.end = start;
  if (next && end && next.start?.getTime() === old.end?.getTime()) next.start = end;
  const error = seasonError(out);
  return error ? { error } : { seasons: out };
}

/** Adds the next season; one with no end set ends the day before it starts. */
export function addSeason(seasons: Season[], start: Date, theme = DEFAULT_THEME): SeasonEdit {
  const out = seasons.map((s) => ({ ...s }));
  const last = out[out.length - 1];
  if (!last.end) last.end = start;
  out.push(makeSeason(last.id + 1, start, null, false, theme));
  const error = seasonError(out);
  return error ? { error } : { seasons: out };
}

/** Cancels the last season, only before it starts. The one before it, if it
 *  runs right up to it, goes back to having no end. */
export function removeSeason(seasons: Season[], id: SeasonId, now: Date = new Date()): SeasonEdit {
  const last = seasons[seasons.length - 1];
  if (seasons.length < 2 || last.id !== id) return { error: "ยกเลิกได้เฉพาะ Season สุดท้าย" };
  if (last.start!.getTime() <= thaiDay(now).getTime()) {
    return { error: `${last.label} เริ่มไปแล้ว ยกเลิกไม่ได้ แก้วันเริ่มแทนได้` };
  }
  const out = seasons.slice(0, -1).map((s) => ({ ...s }));
  const prev = out[out.length - 1];
  if (prev.end?.getTime() === last.start!.getTime()) prev.end = null;
  return { seasons: out };
}

// ---- Cache keys: a cached table must be rebuilt when any window moves. ----

export function packSeasons(seasons: Season[]): string {
  return JSON.stringify(seasons.map((s) => [s.id, s.start?.getTime() ?? null, s.end?.getTime() ?? null]));
}

export function unpackSeasons(packed: string): Season[] {
  const d = (t: number | null) => (t == null ? null : new Date(t));
  return (JSON.parse(packed) as [number, number | null, number | null][]).map(([id, s, e]) =>
    makeSeason(id, d(s), d(e))
  );
}
