"use client";

import { useCallback, useState } from "react";
import type { Achievement } from "@/lib/achievements";
import AchievementCoin from "./AchievementCoin";
import CoinDetail from "./CoinDetail";

export interface SeasonCoins {
  id: number;
  label: string;
  /** Ids of the coins earned in that season. */
  earnedIds: string[];
}

/**
 * The current season's coin grid, plus a souvenir shelf under it for each
 * season before this one. Every coin opens the same detail sheet.
 */
export default function CoinGrid({
  achievements,
  currentLabel,
  seasons,
  shelves,
}: {
  /** The current season's coins, earned or not. */
  achievements: Achievement[];
  currentLabel: string;
  /** Every started season's earned coins, oldest first. */
  seasons: SeasonCoins[];
  /** Finished seasons' souvenirs, newest first. */
  shelves: { id: number; title: string; summary: string; achievements: Achievement[] }[];
}) {
  const [open, setOpen] = useState<Achievement | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const earnedCount = achievements.filter((a) => a.earned).length;
  const earnedIn = (id: string) => seasons.filter((s) => s.earnedIds.includes(id));

  return (
    <>
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-[#f2e3e3]">
            เหรียญสะสม {seasons.length > 1 && <span className="text-[11px] font-normal text-[#c49a9a]">· {currentLabel}</span>}
          </h2>
          <span className="text-[11px] tabular-nums text-[#a87272]">
            {earnedCount}/{achievements.length}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-x-2.5 gap-y-3.5">
          {achievements.map((a, i) => (
            <AchievementCoin key={a.id} achievement={a} index={i} onOpen={() => setOpen(a)} />
          ))}
        </div>
      </section>

      {shelves.map((shelf) => (
        <section
          key={shelf.id}
          className="flex flex-col gap-2.5 rounded-xl border p-3.5"
          style={{ borderColor: "#ffcf4d40", background: "linear-gradient(165deg, #5f1520, #2b070b)" }}
        >
          <div className="flex flex-col gap-0.5">
            <h2 className="text-[13px] font-bold text-[#ffcf4d]">{shelf.title}</h2>
            <span className="text-[11px] tabular-nums text-[#d3b0b0]">{shelf.summary}</span>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {shelf.achievements.map((a, i) => (
              <AchievementCoin key={a.id} achievement={a} index={i} size="sm" onOpen={() => setOpen(a)} />
            ))}
          </div>
        </section>
      ))}

      {open && (
        <CoinDetail
          achievement={open}
          earnedIn={earnedIn(open.id)}
          currentLabel={currentLabel}
          current={achievements.find((a) => a.id === open.id)}
          onClose={close}
        />
      )}
    </>
  );
}
