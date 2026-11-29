"use client";

import { useEffect, useState } from "react";
import { getMyPlayerId, setMyPlayerId, clearMyPlayerId } from "@/lib/myPlayer";

/**
 * Marks this profile as "me" so the home page can link straight here. Purely a
 * shortcut — the profile URL is what actually identifies the player, so if
 * storage is unavailable nothing breaks, the button just won't stick.
 */
export default function RememberMe({ athleteId, name }: { athleteId: string; name: string }) {
  const [isMe, setIsMe] = useState<boolean | null>(null);

  useEffect(() => {
    setIsMe(getMyPlayerId() === athleteId);
  }, [athleteId]);

  if (isMe == null) return null; // avoid a flash of the wrong state

  return isMe ? (
    <div className="flex flex-wrap items-center gap-3 rounded border border-[#5a242b] bg-[#331519] p-3">
      <span className="text-[13px] text-[#e0c9c9]">จำไว้แล้วว่านี่คือคุณ ({name})</span>
      <button
        onClick={() => {
          clearMyPlayerId();
          setIsMe(false);
        }}
        className="ml-auto text-[11px] text-[#b48a8a] hover:text-white hover:underline"
      >
        ไม่ใช่ฉัน
      </button>
    </div>
  ) : (
    <button
      onClick={() => {
        setMyPlayerId(athleteId);
        setIsMe(true);
      }}
      className="self-start rounded border-2 border-[#c8404c] bg-[#331519] px-4 py-2 text-[13px] font-semibold text-[#ff9aa2] hover:border-[#ff9aa2]"
    >
      ⭐ นี่คือฉัน — จำไว้ให้เข้าถึงเร็วขึ้น
    </button>
  );
}
