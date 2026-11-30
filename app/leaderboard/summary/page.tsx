import Link from "next/link";
import { isAdmin } from "@/lib/adminAuth";
import { cachedMissionSummary, MIN_GAMES, visibleSummaries, type MissionSummary } from "@/lib/missionSummary";
import { loadSeasons } from "@/lib/seasonStore";
import SummaryBoard from "./SummaryBoard";
import AwardPresenter from "./AwardPresenter";

export const dynamic = "force-dynamic";

/**
 * A มิชชั่นโคตรตึง season's summary (`?season=`, the newest one when left out): the EXP top five and the top three in seven
 * categories, hall-of-fame style, plus a full-screen award mode for the
 * ceremony. Counts that season only, so it is the season's permanent
 * record. Hidden until the admin opens it on the Season page.
 */
export default async function MissionSummaryPage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string | string[] }>;
}) {
  const [{ season: wanted }, seasons, admin] = await Promise.all([searchParams, loadSeasons(), isAdmin()]);
  const visible = visibleSummaries(seasons, admin);
  const season = wanted
    ? visible.find((s) => String(s.id) === wanted)
    : (visible.find((s) => s.summaryOpen) ?? visible[0]);
  const open = season?.summaryOpen ?? false;
  const summary: MissionSummary | null = season ? await cachedMissionSummary(season.id, seasons) : null;
  // Award mode reads the EXP section last: the season's top prize closes the show.
  const shows = summary ? [...summary.categories, summary.exp] : [];

  return (
    <div
      className="relative min-h-full overflow-hidden font-[family-name:var(--font-pixel-body)]"
      style={{
        background:
          "radial-gradient(ellipse 80% 40% at 50% -5%, #6b4f1688, transparent 70%), radial-gradient(ellipse 60% 40% at 50% 110%, #1f3a6b66, transparent 70%), #111a2b",
      }}
    >
      <main className="relative mx-auto flex w-full max-w-[480px] flex-col gap-6 px-4 pb-12 pt-4 md:max-w-3xl md:px-6 xl:max-w-7xl">
        <Link
          href="/leaderboard"
          className="flex items-center gap-1.5 self-start text-[13px] font-semibold text-[#8fa3bd] hover:text-white"
        >
          <span className="font-[family-name:var(--font-pixel-display)] text-[10px]">&lt;</span>
          อันดับโคตรตึง
        </Link>

        {/* Hero */}
        <header className="flex flex-col items-center gap-3 text-center">
          <span className="relative text-6xl leading-none md:text-7xl">
            <span className="drop-shadow-[0_0_28px_rgba(255,207,77,.6)]">🏆</span>
            <span aria-hidden="true" className="absolute -left-4 top-1 text-xl" style={{ animation: "twinkle 2.2s ease-in-out infinite" }}>
              ✦
            </span>
            <span aria-hidden="true" className="absolute -right-5 top-6 text-base" style={{ animation: "twinkle 2.8s ease-in-out .7s infinite" }}>
              ✦
            </span>
          </span>
          <span className="text-xs font-bold tracking-[0.35em] text-[#e8c766] md:text-sm">TUATUENG HALL OF FAME{season && ` · ${season.label.toUpperCase()}`}</span>
          <h1
            className="text-4xl font-bold leading-tight md:text-5xl xl:text-6xl"
            style={{
              background: "linear-gradient(180deg, #fff6d6, #ffcf4d 55%, #c98f1e)",
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              color: "transparent",
              filter: "drop-shadow(0 0 16px rgba(255,207,77,.35))",
            }}
          >
            สรุปมิชชั่นโคตรตึง {season?.label}
          </h1>
          <p className="max-w-2xl text-[13px] text-[#a9bdd3] md:text-sm">
            อันดับ EXP ที่ 1–5 และ 3 อันดับแรกของแต่ละหมวด นับจากทุกเกมที่เล่นจบใน{season ? ` ${season.label}` : " Season"} · Win Rate นับเฉพาะคนที่เล่น {MIN_GAMES} เกมขึ้นไป ·
            คะแนนเท่ากันได้อันดับเท่ากัน
          </p>
          {visible.length > 1 && (
            <nav className="flex flex-wrap justify-center gap-2">
              {visible.map((s) => (
                <Link
                  key={s.id}
                  href={`/leaderboard/summary?season=${s.id}`}
                  className={`rounded-full border border-[#ffcf4d60] px-4 py-1.5 text-[13px] font-semibold ${
                    s.id === season?.id ? "bg-[#ffcf4d] text-[#111a2b]" : "text-[#e8c766] hover:bg-white/10"
                  }`}
                >
                  {s.label}
                </Link>
              ))}
            </nav>
          )}
          {/* Keyed: award mode keeps its own step, which must not carry over. */}
          {summary && season && <AwardPresenter key={season.id} categories={shows} seasonLabel={season.label} />}
        </header>

        {!summary ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-[#384a63] p-8 text-center">
            <span className="text-4xl">🔒</span>
            <span className="rounded-full bg-amber-300 px-3 py-0.5 text-xs font-bold text-[#0b1c30]">Coming soon</span>
          </div>
        ) : (
          <>
            {!open && (
              <p className="self-center rounded-full bg-amber-300/15 px-4 py-1.5 text-center text-[12px] text-amber-200">
                แอดมินเห็นหน้านี้คนเดียว · ผู้เล่นยังเห็น &quot;Coming soon&quot; จนกว่าจะเปิดที่หน้า Season ของแอดมิน
              </p>
            )}
            <SummaryBoard exp={summary.exp} categories={summary.categories} />
          </>
        )}
      </main>
    </div>
  );
}
