import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { loadSeasonedProgress } from "@/lib/seasonProgress";
import { loadPlayerQuests } from "@/lib/questProgress";
import { isPerDayKind } from "@/lib/quests";
import { expForBadge } from "@/lib/achievementRarity";
import { EXP_RATES } from "@/lib/exp";

export const dynamic = "force-dynamic";

/**
 * "ประวัติการเก็บแต้ม" — where a player's EXP came from: a per-day timeline
 * plus the running total split by source (play, streaks, new partners, medals,
 * quests). Recomputed on every read from the same engine the profile uses, so
 * the numbers here always match the profile total.
 */

const PANEL =
  "border-2 border-(--m-line) m-panel shadow-[5px_5px_0_rgba(0,0,0,0.35)]";

/** "+150" / "−100" — Season 2's withdrawal penalty makes negatives possible. */
const signed = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n).toLocaleString()}`;

/** Session dates are stored at UTC midnight of the intended local date. */
function thaiDate(date: Date): string {
  return date.toLocaleDateString("th-TH", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function PointsHistoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const athlete = await prisma.athlete.findUnique({
    where: { id },
    select: { id: true, name: true },
  });
  if (!athlete) notFound();

  const playerQuests = await loadPlayerQuests(id);
  const seasoned = await loadSeasonedProgress(id, playerQuests.expBySeason);
  // The totals are this season's (what the profile shows); the timeline runs
  // across every season, with a divider where each one starts.
  const progress = seasoned.current.progress;
  const seasonLabel = seasoned.current.season.label;
  const multiSeason = seasoned.seasons.length > 1;
  const qExp = playerQuests.expBySeason.get(seasoned.current.season.id) ?? 0;

  const badgeExp = progress.achievements
    .filter((a) => a.earned)
    .reduce((n, a) => n + expForBadge(a.target), 0);
  // This season's share of each quest (per-day quests clipped to its days), so
  // the list adds up to the quest line above it.
  const completedQuests = (playerQuests.bySeason.get(seasoned.current.season.id) ?? []).filter(
    (q) => q.progress.completed && q.progress.earnedExp > 0
  );
  const { exp } = progress;

  // Every EXP source, so the list adds up to the profile total exactly.
  const sources = [
    { label: `มาเล่น (วันละ ${EXP_RATES.perDay})`, value: exp.attendance },
    { label: `เล่นเกม (เกมละ ${EXP_RATES.perGame})`, value: exp.games },
    { label: `ชนะ (เกมละ ${EXP_RATES.perWin})`, value: exp.wins },
    { label: "มาต่อเนื่อง", value: exp.streakBonus },
    { label: "จับคู่คนใหม่", value: exp.newPartnerBonus },
    { label: "เหรียญที่ปลดล็อก", value: badgeExp },
    { label: "เควสสำเร็จ", value: qExp },
    { label: `จ่ายเงินก่อนเที่ยงคืน (ครั้งละ ${EXP_RATES.onTimePay})`, value: exp.onTimePay },
    { label: `ถอนชื่อ (ครั้งละ ${EXP_RATES.withdrawPenalty})`, value: exp.withdrawPenalty },
  ].filter((s) => s.value !== 0);

  // Newest day first, each tagged with its season for the dividers.
  const days = seasoned.seasons
    .flatMap((s) =>
      s.progress.expDays.map((d) => ({ ...d, seasonLabel: s.season.label })),
    )
    .reverse();

  return (
    <div
      className="min-h-full flex-1 font-[family-name:var(--font-pixel-body)]"
      style={{
        background: "var(--m-page)",
      }}
    >
      <main className="mx-auto flex w-full max-w-[480px] flex-col gap-4 px-3.5 pb-10 pt-4">
        <Link
          href={`/player/${id}`}
          className="flex items-center gap-1.5 self-start text-[13px] font-semibold text-white hover:underline"
        >
          <span className="font-[family-name:var(--font-pixel-display)] text-[10px]">
            &lt;
          </span>
          กลับโปรไฟล์
        </Link>

        <section className={`pixel-frame flex flex-col gap-1 p-4 ${PANEL}`}>
          <h1 className="text-[17px] font-bold text-[#fbf1f1]">
            📜 ประวัติการเก็บแต้ม
          </h1>
          <p className="text-[12.5px] text-(--m-muted)">{athlete.name}</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-[family-name:var(--font-pixel-display)] text-[22px] ${exp.total < 0 ? "text-[#ff8a8a]" : "text-[#6fdc9a]"}`}
            >
              {exp.total.toLocaleString()}
            </span>
            <span className="text-[12px] text-(--m-muted)">
              {multiSeason ? `EXP ${seasonLabel}` : "EXP รวม"}
            </span>
          </div>
          {multiSeason && (
            <span className="text-[11px] tabular-nums text-(--m-muted)">
              EXP รวมทุก Season {seasoned.lifetimeExp.toLocaleString()} · Lv.
              {seasoned.level.level}
            </span>
          )}
        </section>

        {/* No day at all — a withdrawal before ever playing still has a day
            (its −100), so it isn't hidden behind "no points yet". */}
        {days.length === 0 ? (
          <p className={`pixel-frame p-4 text-[13px] text-(--m-muted) ${PANEL}`}>
            ยังไม่มีแต้ม — เริ่มเก็บได้หลังลงเล่นจบเกมแรกครับ
          </p>
        ) : (
          <>
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-bold text-[#f2e3e3]">
                ที่มาของ EXP{multiSeason ? ` · ${seasonLabel}` : ""}
              </h2>
              {sources.length === 0 && (
                <p className="text-[12px] text-(--m-muted)">
                  {seasonLabel} ยังไม่มีแต้ม — เริ่มเก็บใหม่ได้เลยครับ
                </p>
              )}
              <ul className="flex flex-col rounded border border-(--m-line) bg-(--m-panel)">
                {sources.map((s) => (
                  <li
                    key={s.label}
                    className="flex items-center gap-2 border-b border-(--m-line) px-3 py-2 text-[13px] text-(--m-soft) last:border-b-0"
                  >
                    <span>{s.label}</span>
                    <span
                      className={`ml-auto tabular-nums font-semibold ${s.value < 0 ? "text-[#ff8a8a]" : "text-[#6fdc9a]"}`}
                    >
                      {signed(s.value)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {completedQuests.length > 0 && (
              <section className="flex flex-col gap-2">
                <h2 className="text-sm font-bold text-[#f2e3e3]">
                  🎯 เควสที่ทำสำเร็จ
                </h2>
                <ul className="flex flex-col rounded border border-(--m-line) bg-(--m-panel)">
                  {completedQuests.map((q) => (
                    <li
                      key={q.id}
                      className="flex items-center gap-2.5 border-b border-(--m-line) px-3 py-2.5 text-[13px] text-(--m-soft) last:border-b-0"
                    >
                      <span className="text-lg leading-none">{q.icon}</span>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate">{q.title}</span>
                        {/* Per-day quests: show the working, so "+400" reads as
                            two nights rather than an unexplained number. */}
                        {isPerDayKind(q.kind) && (
                          <span className="text-[11px] text-(--m-muted)">
                            {q.progress.progressLabel} × {q.expReward}
                          </span>
                        )}
                      </div>
                      <span className="ml-auto shrink-0 tabular-nums font-semibold text-[#6fdc9a]">
                        {/* Earned, not the rate — a per-day quest pays a
                            multiple, and this list has to add up to the total
                            shown above it. */}
                        +{q.progress.earnedExp.toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-bold text-[#f2e3e3]">รายวัน</h2>
              <p className="-mt-1 text-[11px] text-(--m-muted)">
                แต้มแต่ละวัน (มาเล่น จ่ายเงิน ถอนชื่อ) · ใหม่สุดอยู่บน
              </p>
              <ul className="flex flex-col gap-2">
                {days.map((d, i) => {
                  const parts = [
                    { label: "มาเล่น", v: d.attendance },
                    { label: `${d.games} เกม`, v: d.gamesExp },
                    { label: `ชนะ ${d.wins}`, v: d.winsExp },
                    { label: "ต่อเนื่อง", v: d.streakBonus },
                    { label: "คู่ใหม่", v: d.newPartnerBonus },
                    { label: "จ่ายตรงเวลา", v: d.onTimePay },
                    { label: "ถอนชื่อ", v: d.withdrawPenalty },
                  ].filter((p) => p.v !== 0);
                  const divider =
                    multiSeason &&
                    (i === 0 || days[i - 1].seasonLabel !== d.seasonLabel);
                  return (
                    <li
                      key={d.date.toISOString()}
                      className="flex flex-col gap-2"
                    >
                      {divider && (
                        <span className="text-center text-[11px] font-bold tracking-wider text-[#e8c766]">
                          — {d.seasonLabel} —
                        </span>
                      )}
                      <div className="flex flex-col gap-1.5 rounded border border-(--m-line) bg-(--m-panel) px-3 py-2.5">
                        <div className="flex items-baseline gap-2">
                          <span className="text-[13px] font-semibold text-[#f2e3e3]">
                            {thaiDate(d.date)}
                          </span>
                          <span
                            className={`ml-auto font-[family-name:var(--font-pixel-display)] text-[13px] ${d.total < 0 ? "text-[#ff8a8a]" : "text-[#6fdc9a]"}`}
                          >
                            {signed(d.total)}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {parts.map((p) => (
                            <span
                              key={p.label}
                              className="rounded-full bg-(--m-inset) px-2 py-0.5 text-[10.5px] text-(--m-soft)"
                            >
                              {p.label}{" "}
                              <span
                                className={`tabular-nums ${p.v < 0 ? "text-[#ff8a8a]" : "text-[#6fdc9a]"}`}
                              >
                                {signed(p.v)}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            <p className="text-[11px] text-(--m-muted)">
              คิดใหม่ทุกครั้งจากประวัติจริง — ถ้าแอดมินแก้ผลเกมย้อนหลัง แต้มตรงนี้จะอัปเดตตาม
            </p>
          </>
        )}
      </main>
    </div>
  );
}
