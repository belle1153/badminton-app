import type { CSSProperties, ReactNode } from "react";
import { currentSeason } from "@/lib/seasons";
import { loadSeasons } from "@/lib/seasonStore";
import { seasonTheme } from "@/lib/seasonThemes";

/** Dresses everything inside in the current season's palette. The wrapper has
 *  no box of its own (`contents`), so layouts inside are unchanged. */
export default async function SeasonThemeScope({ children }: { children: ReactNode }) {
  const { theme } = currentSeason(new Date(), await loadSeasons());
  return (
    <div className="contents" style={seasonTheme(theme).vars as CSSProperties}>
      {children}
    </div>
  );
}
