import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/adminAuth";
import { isThemeKey } from "@/lib/seasonThemes";
import { addSeason, editSeason, makeSeason, parseDay, removeSeason, type Season, type SeasonEdit } from "@/lib/seasons";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Applies one edit to the season list. Serializable, because every edit is
 * checked against its neighbours: two admins saving at once must not leave
 * overlapping seasons.
 */
async function apply(edit: (seasons: Season[]) => SeasonEdit): Promise<NextResponse> {
  try {
    const error = await prisma.$transaction(
      async (tx) => {
        const rows = await tx.missionSeason.findMany({ orderBy: { id: "asc" } });
        const before = rows.map((r) => makeSeason(r.id, r.startDate, r.endDate, r.summaryOpen, r.theme));
        if (before.length === 0) return "ยังไม่มีข้อมูล Season ในฐานข้อมูล";
        const result = edit(before);
        if ("error" in result) return result.error;
        const keep = result.seasons.map((s) => s.id);
        await tx.missionSeason.deleteMany({ where: { id: { notIn: keep } } });
        for (const s of result.seasons) {
          const data = { startDate: s.start, endDate: s.end, summaryOpen: s.summaryOpen, theme: s.theme };
          await tx.missionSeason.upsert({ where: { id: s.id }, update: data, create: { id: s.id, ...data } });
        }
        return null;
      },
      // Neon may be waking up: the defaults (2 s / 5 s) fail on a cold start.
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 10_000, timeout: 15_000 }
    );
    return error ? bad(error) : NextResponse.json({ ok: true });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "P2021" || code === "P2022") return bad("ฐานข้อมูลยังไม่ได้อัปเดต (prisma migrate deploy)", 503);
    if (code === "P2034") return bad("มีคนแก้พร้อมกัน ลองอีกครั้ง", 409);
    throw e;
  }
}

async function body(req: NextRequest): Promise<Record<string, unknown>> {
  const b = await req.json().catch(() => null);
  return b && typeof b === "object" ? b : {};
}

/** Start the next season: { start: "YYYY-MM-DD", theme? }. */
export async function POST(req: NextRequest) {
  if (!(await isAdmin())) return bad("ต้องเป็นแอดมิน", 403);
  const b = await body(req);
  const start = parseDay(b.start);
  if (!start) return bad("เลือกวันเริ่มก่อน");
  const { theme } = b;
  if (theme !== undefined && !isThemeKey(theme)) return bad("ไม่พบชุดสีนี้");
  return apply((seasons) => addSeason(seasons, start, theme));
}

/**
 * Edit one season: { id, start, lastDay } for its dates (lastDay is the last
 * day that counts, null = no end set), { id, summaryOpen }, or { id, theme }.
 */
export async function PATCH(req: NextRequest) {
  if (!(await isAdmin())) return bad("ต้องเป็นแอดมิน", 403);
  const b = await body(req);
  const id = b.id;
  if (typeof id !== "number") return bad("ข้อมูลไม่ถูกต้อง");

  if ("summaryOpen" in b) {
    const { summaryOpen } = b;
    if (typeof summaryOpen !== "boolean") return bad("ข้อมูลไม่ถูกต้อง");
    return apply((seasons) =>
      seasons.some((s) => s.id === id)
        ? { seasons: seasons.map((s) => (s.id === id ? { ...s, summaryOpen } : s)) }
        : { error: "ไม่พบ Season นี้" }
    );
  }

  if ("theme" in b) {
    const { theme } = b;
    if (!isThemeKey(theme)) return bad("ไม่พบชุดสีนี้");
    return apply((seasons) =>
      seasons.some((s) => s.id === id)
        ? { seasons: seasons.map((s) => (s.id === id ? { ...s, theme } : s)) }
        : { error: "ไม่พบ Season นี้" }
    );
  }

  const start = b.start === null ? null : parseDay(b.start);
  const last = b.lastDay === null ? null : parseDay(b.lastDay);
  if ((b.start !== null && !start) || (b.lastDay !== null && !last)) return bad("วันที่ไม่ถูกต้อง");
  const end = last && new Date(last.getTime() + 86_400_000);
  return apply((seasons) => editSeason(seasons, id, start, end));
}

/** Cancel a season that hasn't started: { id }. */
export async function DELETE(req: NextRequest) {
  if (!(await isAdmin())) return bad("ต้องเป็นแอดมิน", 403);
  const { id } = await body(req);
  if (typeof id !== "number") return bad("ข้อมูลไม่ถูกต้อง");
  return apply((seasons) => removeSeason(seasons, id));
}
