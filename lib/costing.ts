import { slotClock } from "@/lib/sessionTime";
/**
 * The per-person bill, in ONE place. The admin's คำนวณ page, the players' own
 * cost tab, the Excel/PNG exports and the LINE summary all render from this, so
 * what a player is told they owe is derived exactly the same way everywhere.
 *
 * The club charges a flat entry fee plus a per-game fee:
 *     bill = entryFee + gamesPlayed × gameFee
 * A confirmed sign-up who never came pays the flat no-show fine instead. What
 * the club itself pays the venue (court rent + shuttlecocks) is a separate
 * record, frozen at close — see lib/billing.ts and the close route.
 */

/** Flat fine charged to a confirmed sign-up who never checked in (a no-show). */
export const NO_SHOW_FEE = 100;

/**
 * Discount coupons on the entry fee (ค่าสนาม), picked per person by the admin
 * on the cost page. The game fee is never discounted, and neither is a
 * no-show's fine.
 */
export type Coupon = "FREE_ENTRY" | "HALF_ENTRY";
export const COUPONS: { id: Coupon; label: string }[] = [
  { id: "FREE_ENTRY", label: "ฟรีค่าสนาม" },
  { id: "HALF_ENTRY", label: "ลด 50% ค่าสนาม" },
];

export function parseCoupon(v: unknown): Coupon | null {
  return v === "FREE_ENTRY" || v === "HALF_ENTRY" ? v : null;
}

export function couponLabel(c: Coupon | null): string | null {
  return COUPONS.find((x) => x.id === c)?.label ?? null;
}

/** The entry fee after a coupon: free = 0, half = rounded down (95 → 47). */
export function entryAfterCoupon(entryFee: number, coupon: Coupon | null): number {
  if (coupon === "FREE_ENTRY") return 0;
  if (coupon === "HALF_ENTRY") return Math.floor(entryFee / 2);
  return entryFee;
}

export interface CostAttendee {
  id: string;
  name: string;
  timeSlot: "EARLY" | "LATE";
  checkedOutAt: Date | null;
  gamesPlayed: number;
  /** Signed up for a seat but never checked in — billed the flat no-show fine. */
  noShow?: boolean;
  /** In a game that hasn't finished yet (playing now, or queued on a court). */
  onCourt?: boolean;
  /** Admin has marked their bill collected. */
  paid?: boolean;
  /** Discount on the entry fee. */
  coupon?: Coupon | null;
}

export interface CostRow {
  id: string;
  name: string;
  slot: string; // "19.00" | "20.00" (or the day's own start) — the block they played from
  timeSlot: "EARLY" | "LATE";
  /** Checkout time, or null while still on court / for a no-show. */
  out: Date | null;
  games: number;
  /** Flat entry fee (0 for a no-show). */
  entryBaht: number;
  /** gamesPlayed × gameFee (0 for a no-show). */
  gameBaht: number;
  totalBaht: number;
  /** Still on court: their game count (and so their bill) can still grow. */
  live: boolean;
  /** Confirmed sign-up who never came — billed the flat no-show fine only. */
  noShow: boolean;
  /** In a game that hasn't finished yet — see CostAttendee.onCourt. */
  onCourt: boolean;
  /** Bill already collected. */
  paid: boolean;
  /** Coupon applied to entryBaht — always null for a no-show. */
  coupon: Coupon | null;
}

/**
 * Why a bill can't be ticked "จ่ายแล้ว" yet, as the popup text — or null when
 * it can. The admin collects only once the player is done for the night: their
 * last game finished AND checked out, so the bill can't still grow after it has
 * been marked paid. A no-show never came, so neither applies — their fine can
 * be collected any time. Shared by the cost table (popup) and the paid API (so a
 * stale page can't slip past it).
 */
export function paidBlockMessage(p: {
  name: string;
  noShow?: boolean;
  onCourt?: boolean;
  checkedOutAt: Date | null;
}): string | null {
  if (p.noShow) return null;
  const reasons: string[] = [];
  if (p.onCourt) reasons.push("ยังไม่จบเกมในสนาม / กำลังเล่นอยู่");
  if (p.checkedOutAt == null) reasons.push("ยังไม่เช็คเอาท์");
  if (reasons.length === 0) return null;
  return [
    `ติ๊ก "จ่ายแล้ว" ให้ ${p.name} ยังไม่ได้`,
    ...reasons.map((r) => `• ${r}`),
    "ให้จบเกมในสนามและเช็คเอาท์ก่อน แล้วค่อยติ๊กจ่ายเงินครับ",
  ].join("\n");
}

/**
 * Build one row per attendee. Pass EVERY sign-up that didn't withdraw — a
 * no-show still appears (shown ไม่มา, billed the flat fine), grouped at the top
 * so the fine is easy to collect.
 */
export function buildCostRows(
  attendees: CostAttendee[],
  entryFee: number,
  gameFee: number,
  /** The day's start time — the slot column shows each block's real start. */
  startTime: string | null = null
): { rows: CostRow[] } {
  const rows = attendees
    .map((a): CostRow => {
      const base = {
        id: a.id,
        name: a.name,
        slot: slotClock(startTime, a.timeSlot),
        timeSlot: a.timeSlot,
        games: a.gamesPlayed,
        onCourt: a.onCourt ?? false,
        paid: a.paid ?? false,
      };
      // Didn't come: flat no-show fine, no entry/game, no clock.
      if (a.noShow) {
        return { ...base, out: null, games: 0, entryBaht: 0, gameBaht: 0, totalBaht: NO_SHOW_FEE, live: false, noShow: true, coupon: null };
      }
      const coupon = a.coupon ?? null;
      const entryBaht = entryAfterCoupon(entryFee, coupon);
      const gameBaht = a.gamesPlayed * gameFee;
      return {
        ...base,
        coupon,
        out: a.checkedOutAt,
        entryBaht,
        gameBaht,
        totalBaht: entryBaht + gameBaht,
        live: a.checkedOutAt == null,
        noShow: false,
      };
    })
    // No-shows first (grouped for collecting the fine), then 1 ทุ่ม before
    // 2 ทุ่ม, each A–Z by name.
    .sort(
      (a, b) =>
        (a.noShow ? 0 : 1) - (b.noShow ? 0 : 1) ||
        (a.timeSlot === "EARLY" ? 0 : 1) - (b.timeSlot === "EARLY" ? 0 : 1) ||
        a.name.localeCompare(b.name, "th")
    );

  return { rows };
}

/**
 * Per-person pricing in force for a session: the values frozen onto it at close,
 * else the club's current settings (what closing it now would charge).
 */
export function sessionFees(
  session: { status: string; entryFee: number | null; gameFee: number | null },
  settings: { entryFee: number; gameFee: number } | null
): { entryFee: number; gameFee: number } {
  const closed = session.status === "CLOSED";
  return {
    entryFee: (closed ? session.entryFee : null) ?? settings?.entryFee ?? 0,
    gameFee: (closed ? session.gameFee : null) ?? settings?.gameFee ?? 0,
  };
}

/**
 * Court rate / ball price a session's CLUB cost is billed at (court rent +
 * shuttlecocks the club owes the venue) — unrelated to the per-person bill, kept
 * for the club's own record. Whatever the admin picked for the day, else the
 * first master entry. Both the close route and the cost page resolve them the
 * same way so a closed day reads back exactly as it was charged.
 */
export function sessionPrices(
  session: { courtRateId: string | null; shuttlecockTypeId: string | null },
  courtRates: { id: string; pricePerHour: number }[],
  shuttlecockTypes: { id: string; pricePerPiece: number }[]
): { rate: number; ballPrice: number } {
  const rate =
    (session.courtRateId ? courtRates.find((c) => c.id === session.courtRateId) : courtRates[0])
      ?.pricePerHour ?? 0;
  const ballPrice =
    (session.shuttlecockTypeId
      ? shuttlecockTypes.find((s) => s.id === session.shuttlecockTypeId)
      : shuttlecockTypes[0])?.pricePerPiece ?? 0;
  return { rate, ballPrice };
}
