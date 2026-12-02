import Link from "next/link";
import { cachedLeaderboard, type LeaderboardEntry } from "@/lib/leaderboard";
import QuestBoard from "./QuestBoard";
import { latestSummary } from "@/lib/missionSummary";
import { currentSeason, hasEnded, lastDay, thaiSeasonDate } from "@/lib/seasons";
import { loadSeasons } from "@/lib/seasonStore";

export const dynamic = "force-dynamic";

/**
 * Everyone with EXP, ranked, with the first three on a podium.
 *
 * The whole club, not a top 10: members asked to see where they stand even
 * when it's further down the list.
 *
 * Shares the player profile's retro treatment — it's the same reward world.
 */

/** Podium metals, tallest block first. Deliberately not the rank colours: a
 *  podium reads as gold/silver/bronze regardless of anyone's level. */
const PLACE = [
  { h: "h-28 lg:h-40", metal: "#ffcf4d", dim: "#6b4f16", label: "1" },
  { h: "h-20 lg:h-28", metal: "#cfd8e3", dim: "#4a5563", label: "2" },
  { h: "h-16 lg:h-20", metal: "#e0955a", dim: "#5c3a1c", label: "3" },
] as const;

function Avatar({
  entry,
  size,
  ring,
}: {
  entry: LeaderboardEntry;
  size: number;
  ring: string;
}) {
  return (
    <div
      className="box-border shrink-0 rounded-full p-0.5"
      style={{ width: `calc(${size}px * var(--podium-scale, 1))`, height: `calc(${size}px * var(--podium-scale, 1))`, border: `3px solid ${ring}`, boxShadow: `0 0 12px ${ring}88` }}
    >
      {entry.hasPhoto ? (
        // Plain <img>: the photo API is versioned with a query string, which
        // next/image rejects for local sources unless localPatterns is set.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/athletes/${entry.athleteId}/photo?v=${entry.photoVersion}`}
          alt={entry.name}
          className="h-full w-full rounded-full object-cover"
        />
      ) : (
        <div className="grid h-full w-full place-items-center rounded-full bg-(--m-inset) text-xl">
          🏸
        </div>
      )}
    </div>
  );
}

export default async function LeaderboardPage() {
  const [top, summary, seasons] = await Promise.all([cachedLeaderboard(), latestSummary(false), loadSeasons()]);
  const season = currentSeason(new Date(), seasons);
  const firstSeason = season.start == null;

  // Everyone who holds each of the top three places — a tie puts two or more
  // people on the same block rather than pushing one of them off it.
  // Below-zero EXP (withdrew before playing) never stands on the podium, even
  // early in a season when fewer than three people have scored.
  const holdersOf = (place: number) => top.filter((e) => e.rank === place && e.exp > 0);
  // Rendered 2nd, 1st, 3rd so first place stands in the middle.
  const podium = [
    { place: 2, holders: holdersOf(2) },
    { place: 1, holders: holdersOf(1) },
    { place: 3, holders: holdersOf(3) },
  ];
  const rest = top.filter((e) => e.rank > 3 || e.exp <= 0);
  // Below the podium a place can still be shared. Mark those "=4" so a repeated
  // number reads as a genuine tie rather than a mistake.
  const sharedRanks = new Set(
    rest.map((e) => e.rank).filter((r, _, all) => all.filter((x) => x === r).length > 1)
  );

  return (
    <div
      className="min-h-full flex-1 font-[family-name:var(--font-pixel-body)]"
      style={{
        background: "var(--m-page)",
      }}
    >
      <main className="mx-auto flex w-full max-w-[480px] flex-col gap-5 px-3.5 pb-10 pt-4 md:max-w-[720px] lg:max-w-[1280px] lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-1.5 self-start text-[13px] font-semibold text-white hover:underline"
        >
          <span className="font-[family-name:var(--font-pixel-display)] text-[10px]">&lt;</span>
          หน้าแรก
        </Link>

        <div className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 text-xl font-bold text-[#fbf1f1]">
            🏆 อันดับโคตรตึง!
            <span className="rounded-full bg-amber-300 px-2.5 py-0.5 text-[11px] font-bold text-[#2a0d10]">
              {season.label}
              {hasEnded(season) && " · จบแล้ว"}
            </span>
          </h1>
          <p className="text-[12.5px] text-(--m-soft)">
            {firstSeason
              ? "อันดับทุกคนในก๊วน — วัดจาก EXP"
              : `อันดับทุกคนในก๊วน — วัดจาก EXP ของ ${season.label} (นับใหม่ทุก Season · Lv. ไม่ลด)${
                  season.end && !hasEnded(season) ? ` · ถึง ${thaiSeasonDate(lastDay(season.end))}` : ""
                }`}
          </p>
        </div>

        {summary && (
          <Link
            href={`/leaderboard/summary?season=${summary.id}`}
            className="flex items-center justify-between rounded border-2 border-amber-300/70 bg-(--m-panel) px-3 py-2.5 text-[13px] font-semibold text-amber-300 hover:bg-(--m-hover)"
          >
            🏆 สรุป {summary.label} · Hall of Fame
            <span className="font-[family-name:var(--font-pixel-display)] text-[10px]">&gt;</span>
          </Link>
        )}

        {/* Phone: podium, list, quests, one under the other. Desktop: quests sit
            beside the podium and the list runs the full width below in columns. */}
        <div className="flex flex-col gap-5 lg:flex-row lg:flex-wrap">
        {top.length === 0 ? (
          <p className="rounded lg:min-w-[400px] lg:flex-[3] border-2 border-(--m-line) bg-(--m-panel) p-4 text-[13px] text-(--m-muted)">
            {firstSeason
              ? "ยังไม่มีใครมีสถิติ — อันดับจะขึ้นหลังมีเกมที่เล่นจบครับ"
              : `${season.label} เพิ่งเริ่ม — อันดับจะขึ้นหลังมีเกมที่เล่นจบครับ`}
          </p>
        ) : (
          <>
            {/* Podium — one block per place, everyone tied stands on it */}
            <section className="pixel-frame m-panel flex items-end justify-center gap-2 border-2 border-(--m-line) px-3 pt-4 lg:min-w-[400px] lg:flex-[3] lg:gap-4 lg:px-8 lg:pt-6 lg:[--podium-scale:1.4]">
              {podium.map(({ place, holders }) => {
                const style = PLACE[place - 1];
                const isFirst = place === 1;
                // Avatars shrink as a block gets crowded so the column keeps
                // its width and the three blocks stay aligned.
                const size = holders.length > 2 ? 34 : holders.length > 1 ? 42 : isFirst ? 64 : 52;
                return (
                  <div key={place} className="flex w-1/3 flex-col items-center gap-1.5">
                    {isFirst && <span className="text-xl leading-none">👑</span>}

                    <div className="flex flex-wrap items-end justify-center gap-1.5">
                      {holders.map((entry) => (
                        <Link
                          key={entry.athleteId}
                          href={`/player/${entry.athleteId}`}
                          className="flex max-w-full flex-col items-center gap-1"
                        >
                          <Avatar entry={entry} size={size} ring={style.metal} />
                          <span className="max-w-[72px] truncate text-[11px] lg:max-w-[140px] lg:text-sm font-semibold text-[#f2e3e3]">
                            {entry.name}
                          </span>
                        </Link>
                      ))}
                    </div>

                    <span
                      className="font-[family-name:var(--font-pixel-display)] text-[10px] lg:text-sm"
                      style={{ color: style.metal }}
                    >
                      {holders[0]?.exp.toLocaleString() ?? "—"}
                    </span>

                    <div
                      className={`pixel-frame flex w-full items-start justify-center pt-2 ${style.h}`}
                      style={{
                        background: `linear-gradient(180deg, ${style.metal}, ${style.dim})`,
                        boxShadow: "inset 0 2px 0 rgba(255,255,255,.35), 0 4px 0 rgba(0,0,0,.4)",
                      }}
                    >
                      <span
                        className="font-[family-name:var(--font-pixel-display)] text-[20px]"
                        style={{ color: "#3a0a10", textShadow: "0 1px 0 rgba(255,255,255,.4)" }}
                      >
                        {style.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </section>

            {/* 4th place down to the last player with EXP */}
            {rest.length > 0 && (
              <section className="rounded border border-(--m-line) bg-(--m-panel) lg:order-1 lg:w-full lg:columns-2 lg:gap-0 lg:[column-rule:1px_solid_var(--m-line)] xl:columns-3">
                {rest.map((entry) => (
                  <Link
                    key={entry.athleteId}
                    href={`/player/${entry.athleteId}`}
                    className="flex break-inside-avoid items-center gap-3 border-b border-(--m-line) px-3 py-2.5 last:border-b-0 hover:bg-(--m-hover)"
                  >
                    {/* Wide enough for "=100" — three digits plus the tie marker. */}
                    <span className="w-11 shrink-0 font-[family-name:var(--font-pixel-display)] text-[11px] text-(--m-faint)">
                      {sharedRanks.has(entry.rank) ? "=" : ""}
                      {entry.rank}
                    </span>
                    <Avatar entry={entry} size={36} ring={entry.theme.accent} />
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate text-[13px] font-semibold text-[#f2e3e3]">
                        {entry.name}
                      </span>
                      <span className="text-[11px] text-(--m-muted)">
                        Lv.{entry.level} {entry.rankTitle}
                      </span>
                    </div>
                    <span
                      className={`ml-auto shrink-0 text-[12px] tabular-nums ${entry.exp < 0 ? "text-[#ff8a8a]" : "text-(--m-soft)"}`}
                    >
                      {entry.exp.toLocaleString()} EXP
                    </span>
                  </Link>
                ))}
              </section>
            )}

            <p className="text-[11px] text-(--m-muted) lg:order-2 lg:w-full">
              EXP มาจากการมาเล่นและลงสนามจริง — คนละเรื่องกับระดับมือ · คะแนนเท่ากันได้อันดับเท่ากัน
            </p>
          </>
        )}

        <QuestBoard />
        </div>
      </main>
    </div>
  );
}
