import { EXP_RATES } from "@/lib/exp";
import { RARITY_EXP, RARITY_PALETTE, rarityFor, type Rarity } from "@/lib/achievementRarity";
import { computeAchievements } from "@/lib/achievements";
import AchievementCoin from "./[id]/AchievementCoin";
import { expForStep } from "@/lib/levels";

/**
 * The club's announcement of how Mission โคตรตึง! works.
 *
 * Every number is read from the scoring code rather than typed in. The club's
 * first hand-written version promised EXP for checking out (removed months
 * earlier), said the new-partner bonus capped at 3 (it's 5), and called the
 * attendance award "เช็คอิน" when nothing checks the check-in button. Rules
 * people act on have to come from the same constants that score them.
 */
export default function MissionRules({ seasonLine }: { seasonLine: string }) {
  const rules: { label: string; value: string; minus?: boolean }[] = [
    { label: "มาเล่น 1 วัน (มีเกมที่เล่นจบ)", value: `+${EXP_RATES.perDay}` },
    { label: "เล่น 1 เกม", value: `+${EXP_RATES.perGame}` },
    { label: "ชนะ 1 เกม", value: `+${EXP_RATES.perWin}` },
    {
      label: `มาต่อเนื่องหลายครั้งติด (สูงสุด ${EXP_RATES.streakCapDays} ครั้ง)`,
      value: `+${EXP_RATES.streakBonus}/ครั้ง`,
    },
    {
      label: `จับคู่กับคนที่ไม่เคยเล่นด้วยมาก่อนเลย — นับครั้งเดียวต่อคนต่อ Season (สูงสุด ${EXP_RATES.newPartnerDailyCap} คน/วัน และไม่เกิน ${EXP_RATES.newPartnerWeeklyCap} คน/สัปดาห์)`,
      value: `+${EXP_RATES.newPartnerBonus}/คน`,
    },
    {
      label: "เก็บเหรียญได้ 1 เหรียญ",
      value: `+${RARITY_EXP.common}–${RARITY_EXP.legendary}`,
    },
    {
      label: "จ่ายเงินตรงเวลา — จ่ายก่อนเที่ยงคืนของวันที่ตี (ค่าปรับคนไม่มาไม่นับ)",
      value: `+${EXP_RATES.onTimePay}/ครั้ง`,
    },
    {
      label: "ถอนชื่อ — นับวันละครั้ง (ถอนแล้วลงชื่อกลับมาวันเดิมไม่โดน)",
      value: `−${EXP_RATES.withdrawPenalty}/ครั้ง`,
      minus: true,
    },
  ];

  // Counted from the real badge list, so the tier table can't claim a count
  // that no longer matches after a badge is added or removed.
  const allBadges = computeAchievements({
    gamesPlayed: 0,
    wins: 0,
    draws: 0,
    daysPlayed: 0,
    longestStreakDays: 0,
    distinctPartners: 0,
    bestDayGames: 0,
    bestPartnerGames: 0,
    bestDayHours: 0,
    longDays: 0,
    bestDayPartners: 0,
    bestDayWinStreak: 0,
    onTimePayments: 0,
    isFoundingMember: false,
  });

  const tiers: { rarity: Rarity; example: string; note: string }[] = [
    { rarity: "common", example: "🐣", note: "เป้าหมายเล็ก เช่น มาเล่นครั้งแรก" },
    { rarity: "rare", example: "💪", note: "เช่น ชนะครบ 10 เกม, มาครบ 5 วัน" },
    { rarity: "epic", example: "🥈", note: "เช่น เล่นครบ 100 เกม, มาครบ 25 วัน" },
    { rarity: "legendary", example: "🏆", note: "ยากสุด เช่น เล่นครบ 500 เกม, รุ่นบุกเบิก" },
  ];

  const tierRows = tiers.map((t) => ({
    ...t,
    palette: RARITY_PALETTE[t.rarity],
    exp: RARITY_EXP[t.rarity],
    count: allBadges.filter((b) => rarityFor(b.target) === t.rarity).length,
  }));

  const wholeSetExp = allBadges.reduce((n, b) => n + RARITY_EXP[rarityFor(b.target)], 0);

  return (
    <section className="flex flex-col gap-4 rounded-2xl border-2 border-(--m-line-strong) m-panel p-5 text-stone-200 shadow-[0_0_16px_color-mix(in_srgb,var(--m-line)_55%,transparent)]">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-lg font-bold text-(--m-link)">ภารกิจ &quot;Mission โคตรตึง!&quot; 🚀🏸🏆</h2>
        <p className="text-sm text-(--m-soft)">
          เล่นแบดที่ก๊วนแล้วเก็บคะแนน EXP และเหรียญสะสม เพิ่ม Level ของตัวเอง ลุ้นรับรางวัล 🎉
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-bold text-(--m-link)">🔸 กติกาง่ายๆ</h3>
        <ul className="flex flex-col gap-1.5 text-[13px] text-(--m-soft)">
          <li className="flex gap-2">
            <span className="text-(--m-line-strong)">•</span>
            <span>
              ลงชื่อมาเล่นผ่านแอป Tua Tueng Go! —{" "}
              <strong className="text-stone-100">ใช้ชื่อเดิมทุกครั้ง</strong> ระบบจะดึงประวัติเดิมให้
              (อยากเปลี่ยนชื่อแจ้งแอดมิน)
            </span>
          </li>
          <li className="flex gap-2">
            <span className="text-(--m-line-strong)">•</span>
            <span>ยิ่งมาเล่นและลงสนามบ่อย ยิ่งได้ EXP และเหรียญ ทำให้อัพ Level เร็วขึ้น</span>
          </li>
          <li className="flex gap-2">
            <span className="text-(--m-line-strong)">•</span>
            <span>
              <strong className="text-stone-100">Level ไม่เกี่ยวกับระดับมือ</strong> (RK BG N S P) —
              วัดจากความขยันมาเล่นเป็นหลัก
            </span>
          </li>
          <li className="flex gap-2">
            <span className="text-(--m-line-strong)">•</span>
            <span>
              <strong className="text-stone-100">EXP และเหรียญเริ่มนับใหม่ทุก Season</strong> — Level
              สะสมต่อ ไม่ลด · ของ Season ก่อนยังดูได้ในโปรไฟล์
            </span>
          </li>
          <li className="flex gap-2">
            <span className="text-(--m-line-strong)">•</span>
            <span>สมาชิก Top 5 จะได้รับรางวัลจากก๊วนตัวตึง 🏆</span>
          </li>
        </ul>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-bold text-(--m-link)">🔹 คะแนน EXP ได้จาก...</h3>
        <ul className="flex flex-col divide-y divide-(--m-line)/60 rounded-lg border border-(--m-line) bg-(--m-inset)">
          {rules.map((r) => (
            <li key={r.label} className="flex items-center gap-3 px-3 py-2 text-[13px]">
              <span className="text-(--m-soft)">{r.label}</span>
              <span
                className={`ml-auto shrink-0 font-bold tabular-nums ${r.minus ? "text-rose-400" : "text-emerald-400"}`}
              >
                {r.value}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-1.5 rounded-lg border border-(--m-line) bg-(--m-inset) px-3 py-2.5">
          <p className="text-[11px] font-semibold text-(--m-link)">
            ตัวอย่าง &quot;คู่ที่ไม่เคยเล่นด้วย&quot;
          </p>
          <p className="text-[11px] leading-relaxed text-(--m-muted)">
            จันทร์ เล่นกับ A, B, C → ใหม่ทั้ง 3 คน{" "}
            <span className="font-semibold text-emerald-400">
              +{EXP_RATES.newPartnerBonus * 3}
            </span>
            <br />
            พุธ เล่นกับ A, X, Y → A เคยเล่นด้วยแล้ว เหลือ X, Y ที่ใหม่{" "}
            <span className="font-semibold text-emerald-400">
              +{EXP_RATES.newPartnerBonus * 2}
            </span>
          </p>
          <p className="text-[11px] text-(--m-faint)">
            สัปดาห์นี้ได้ไปแล้ว 5 คน (เพดาน {EXP_RATES.newPartnerWeeklyCap} คน/สัปดาห์ นับจันทร์–อาทิตย์)
          </p>
        </div>

        <p className="text-[11px] text-(--m-faint)">
          ขึ้น Level 2 ต้องสะสม {expForStep(1).toLocaleString()} EXP (ประมาณมาเล่น 2 ครั้ง)
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-bold text-(--m-link)">
          🏅 ระดับเหรียญ — มี {tiers.length} ระดับ ({allBadges.length} เหรียญ)
        </h3>
        <ul className="flex flex-col divide-y divide-(--m-line)/60 rounded-lg border border-(--m-line) bg-(--m-inset)">
          {tierRows.map((t) => (
            <li key={t.rarity} className="flex items-center gap-3 px-3 py-2.5">
              {/* Same ring shading the coins use, so the tier is recognisable
                  on the profile at a glance. */}
              <span className="shrink-0">
                <AchievementCoin
                  size="sm"
                  index={0}
                  achievement={{
                    id: `tier-${t.rarity}`,
                    icon: t.example,
                    label: t.palette.label,
                    earned: true,
                    target: t.rarity === "legendary" ? null : t.rarity === "epic" ? 50 : t.rarity === "rare" ? 5 : 1,
                    current: null,
                  }}
                />
              </span>
              <div className="flex min-w-0 flex-col">
                <span className="text-[13px] font-semibold text-stone-200">
                  {t.palette.label}{" "}
                  <span className="text-[11px] font-normal text-(--m-faint)">({t.count} เหรียญ)</span>
                </span>
                <span className="text-[11px] text-(--m-muted)">{t.note}</span>
              </div>
              <span className="ml-auto shrink-0 text-[13px] font-bold tabular-nums text-emerald-400">
                +{t.exp}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-[11px] text-(--m-faint)">
          เก็บครบทุกเหรียญได้ {wholeSetExp.toLocaleString()} EXP · เหรียญเป็นของแถมจากการมาเล่น
          ไม่ใช่ทางลัดข้ามเลเวล
        </p>
      </div>

      <div className="flex flex-col gap-1 border-t border-(--m-line) pt-3">
        <p className="text-[13px] text-(--m-soft)">
          🗓 {seasonLine}
        </p>
        <p className="text-[13px] text-(--m-link)">😄 มาเก็บเลเวลไปด้วยกันนะครับ 🥰</p>
      </div>
    </section>
  );
}
