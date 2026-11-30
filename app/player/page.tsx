import { currentSeason, hasEnded, lastDay, thaiSeasonDate } from "@/lib/seasons";
import { loadSeasons } from "@/lib/seasonStore";
import PlayerPicker from "./PlayerPicker";

export const dynamic = "force-dynamic";

/** Server shell for the picker: only the season's dates come from the database. */
export default async function PlayerPickerPage() {
  const season = currentSeason(new Date(), await loadSeasons());
  const end = season.end ? thaiSeasonDate(lastDay(season.end)) : "ยังไม่มีกำหนด";
  const seasonLine = [
    season.start ? `${season.label} เริ่ม ${thaiSeasonDate(season.start)}` : season.label,
    hasEnded(season) ? `จบแล้วเมื่อ ${end}` : `วันสิ้นสุดกิจกรรม: ${end}`,
  ].join(" · ");
  return <PlayerPicker seasonLine={seasonLine} />;
}
