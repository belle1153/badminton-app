import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/adminAuth";
import { currentSeason, hasEnded, lastDay, thaiDay } from "@/lib/seasons";
import { loadSeasons } from "@/lib/seasonStore";
import SeasonManager, { type SeasonView } from "./SeasonManager";

export const dynamic = "force-dynamic";

const day = (d: Date) => d.toISOString().slice(0, 10);

export default async function SeasonsAdminPage() {
  if (!(await isAdmin())) redirect("/admin/login");

  const now = new Date();
  const seasons = await loadSeasons();
  const current = currentSeason(now, seasons).id;
  const views: SeasonView[] = seasons.map((s) => ({
    id: s.id,
    label: s.label,
    start: s.start ? day(s.start) : null,
    lastDay: s.end ? day(lastDay(s.end)) : null,
    status: s.id > current ? "upcoming" : hasEnded(s, now) ? "ended" : "running",
    summaryOpen: s.summaryOpen,
    theme: s.theme,
    // Finished seasons have no page left that wears their colours.
    themed: s.id >= current,
  }));

  return (
    <main className="max-w-2xl mx-auto w-full p-6 flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-bold">🏆 Season</h1>
        <p className="text-sm text-gray-500">
          เริ่ม Season ใหม่ = EXP อันดับ เหรียญ และสถิติในโปรไฟล์เริ่มนับ 0 · Level ไม่ลด
          ของเก่าเข้าตู้ที่ระลึก
        </p>
        <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
          ไม่มีอะไรถูกลบ ระบบแค่แบ่งประวัติตามวันที่ ถ้าตั้งผิด แก้วันกลับแล้วแต้มกลับมาเหมือนเดิม
          <br />
          แต่การเลื่อนวันย้อนหลังทำให้ EXP เหรียญ และ <b>Level ของทุกคนคิดใหม่</b> (อาจขึ้นหรือลงได้)
        </p>
      </div>

      <SeasonManager seasons={views} today={day(thaiDay(now))} />
    </main>
  );
}
