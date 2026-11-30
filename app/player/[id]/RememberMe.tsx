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
    <div className="flex flex-wrap items-center gap-3 rounded border border-(--m-line) bg-(--m-panel) p-3">
      <span className="text-[13px] text-(--m-soft)">จำไว้แล้วว่านี่คือคุณ ({name})</span>
      <button
        onClick={() => {
          clearMyPlayerId();
          setIsMe(false);
        }}
        className="ml-auto text-[11px] text-(--m-muted) hover:text-white hover:underline"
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
      className="self-start rounded border-2 border-(--m-line-strong) bg-(--m-panel) px-4 py-2 text-[13px] font-semibold text-(--m-link) hover:border-(--m-link)"
    >
      ⭐ นี่คือฉัน — จำไว้ให้เข้าถึงเร็วขึ้น
    </button>
  );
}
