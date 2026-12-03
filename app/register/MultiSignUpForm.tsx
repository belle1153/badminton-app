"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { type SkillLevel } from "@/lib/matching";
import { addMySignup } from "@/lib/mySignups";
import Toast from "../session/Toast";
import IdentityConfirm, { type SimilarPlayer } from "../session/IdentityConfirm";
import { slotLabel, slotTime } from "@/lib/sessionTime";
import { blocksNewName, ENGLISH_NAME_HINT } from "@/lib/nameRules";

interface DayOption {
  id: string;
  label: string;
  /** The day's start time — a non-19:00 day names its blocks by clock time. */
  startTime: string;
}

interface AthleteSuggestion {
  id: string;
  name: string;
  skillLevel: SkillLevel;
}

type Slot = "EARLY" | "LATE";

export default function MultiSignUpForm({ days }: { days: DayOption[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [athleteId, setAthleteId] = useState<string | null>(null);
  // Multi-select: sign up for several days at once with one tap on "ลงชื่อ".
  const [selectedDays, setSelectedDays] = useState<Set<string>>(
    () => new Set(days[0] ? [days[0].id] : [])
  );
  const [timeSlot, setTimeSlot] = useState<Slot>("EARLY");
  const [doneDays, setDoneDays] = useState<Set<string>>(new Set());
  const [suggestions, setSuggestions] = useState<AthleteSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  /** Existing players whose names look like what was typed; null = not asking. */
  const [similar, setSimilar] = useState<SimilarPlayer[] | null>(null);
  /** The days being signed up for when the identity question interrupted. */
  const [pendingDays, setPendingDays] = useState<DayOption[]>([]);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearMessage = useCallback(() => setMessage(null), []);
  // New names must be English; an existing (even Thai) name picked or typed in
  // full is fine. The server checks again.
  const nameBlocked = blocksNewName(name, athleteId !== null, suggestions);

  // One time choice covers every ticked day. When they all start at the same
  // time the button is just that time ("19:00 น."); when they don't, it reads
  // รอบแรก / รอบสอง with each day's time for that block underneath.
  const ticked = days.filter((d) => selectedDays.has(d.id));
  const slotTimes = (slot: Slot) => [
    ...new Set((ticked.length ? ticked : days).map((d) => slotTime(d.startTime, slot))),
  ];
  const mixedTimes = slotTimes("EARLY").length > 1;

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!name.trim()) {
      setSuggestions([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      const res = await fetch(`/api/athletes?q=${encodeURIComponent(name.trim())}`);
      if (res.ok) setSuggestions(await res.json());
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [name]);

  async function signUp(
    day: DayOption,
    confirmMove: boolean,
    identity?: { athleteId?: string; confirmNewPlayer?: boolean }
  ): Promise<{ text: string; ok: boolean; askIdentity?: SimilarPlayer[] }> {
    const res = await fetch(`/api/sessions/${day.id}/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        athleteId: identity?.athleteId ?? athleteId,
        name,
        timeSlot,
        confirmMove,
        confirmNewPlayer: identity?.confirmNewPlayer,
      }),
    });
    const data = await res.json();
    // Close to an existing player's name — stop the whole batch and ask once,
    // rather than asking again for every selected day.
    if (res.status === 409 && data.needsIdentityConfirm) {
      return { text: "", ok: false, askIdentity: data.similarPlayers };
    }
    if (res.status === 409 && data.alreadySignedUp && !confirmMove) {
      const label = slotLabel(day.startTime, timeSlot);
      if (confirm(`${day.label}: ${data.error}\nต้องการย้ายมารอบ ${label} ใช่ไหมครับ?`)) {
        return signUp(day, true);
      }
      return { text: `${day.label}: คงรอบเดิมไว้`, ok: true };
    }
    if (!res.ok) return { text: `${day.label}: ${data.error ?? "ลงชื่อไม่สำเร็จ"}`, ok: false };
    addMySignup(day.id, data.id);
    if (data.athleteId) setAthleteId(data.athleteId);
    setDoneDays((prev) => new Set(prev).add(day.id));
    return {
      text: `${day.label}: ลงชื่อสำเร็จ${data.status === "WAITLIST" ? " (สำรอง)" : ""}`,
      ok: true,
    };
  }

  /**
   * Signs up for each selected day. Returns null when the server asked who the
   * player is — the panel takes over and `resolveIdentity` re-runs the batch,
   * so the question is asked once for the whole submission, not once per day.
   */
  async function runDays(
    targets: DayOption[],
    identity?: { athleteId?: string; confirmNewPlayer?: boolean }
  ): Promise<Map<string, { text: string; ok: boolean }> | null> {
    const results = new Map<string, { text: string; ok: boolean }>();
    for (const day of targets) {
      const r = await signUp(day, false, identity);
      if (r.askIdentity) {
        setSimilar(r.askIdentity);
        setPendingDays(targets);
        return null;
      }
      results.set(day.id, r);
    }
    return results;
  }

  async function resolveIdentity(identity: { athleteId?: string; confirmNewPlayer?: boolean }) {
    setSimilar(null);
    setLoading(true);
    try {
      if (identity.athleteId) setAthleteId(identity.athleteId);
      const results = await runDays(pendingDays, identity);
      if (!results) return;
      setMessage({
        text: [...results.values()].map((r) => r.text).join("\n"),
        ok: [...results.values()].every((r) => r.ok),
      });
      setSuggestions([]);
      setSelectedDays((prev) => {
        const next = new Set(prev);
        for (const d of pendingDays) if (results.get(d.id)?.ok) next.delete(d.id);
        return next;
      });
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  function toggleDay(id: string) {
    setSelectedDays((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const targets = days.filter((d) => selectedDays.has(d.id));
    if (targets.length === 0) {
      setMessage({ text: "เลือกวันก่อนครับ", ok: false });
      return;
    }
    if (nameBlocked) {
      setMessage({ text: ENGLISH_NAME_HINT, ok: false });
      return;
    }
    setLoading(true);
    setSimilar(null);
    try {
      const results = await runDays(targets);
      if (!results) return; // asking who they are; the panel is showing
      setMessage({
        text: [...results.values()].map((r) => r.text).join("\n"),
        ok: [...results.values()].every((r) => r.ok),
      });
      setSuggestions([]);
      // Drop days that went through (ok) so a second submit doesn't re-hit
      // them; keep failed days selected for a retry, and keep the name typed.
      setSelectedDays((prev) => {
        const next = new Set(prev);
        for (const d of targets) if (results.get(d.id)?.ok) next.delete(d.id);
        return next;
      });
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-lg border border-gray-200 p-4">
      <div className="relative">
        <input
          required
          placeholder="ชื่อภาษาอังกฤษ (พิมพ์เพื่อค้นหา)"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setAthleteId(null);
            setShowSuggestions(true);
          }}
          onFocus={() => setShowSuggestions(true)}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
          className="input"
          autoComplete="off"
        />
        {showSuggestions && suggestions.length > 0 && (
          <ul className="absolute z-10 top-full left-0 right-0 bg-white border border-gray-200 rounded-md shadow-sm mt-1 max-h-48 overflow-y-auto">
            {suggestions.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onMouseDown={() => {
                    setName(s.name);
                    setAthleteId(s.id);
                    setSuggestions([]);
                    setShowSuggestions(false);
                  }}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
                >
                  {s.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {nameBlocked && (
        <p className="-mt-1 text-xs text-red-600">{ENGLISH_NAME_HINT}</p>
      )}

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-gray-700">เลือกวัน (เลือกได้หลายวัน)</span>
        <div className="grid grid-cols-1 gap-2">
          {days.map((d) => {
            const selected = selectedDays.has(d.id);
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => toggleDay(d.id)}
                className={`w-full rounded-md border px-3 py-2.5 text-sm font-medium text-center ${
                  selected
                    ? "bg-brand-600 text-white border-brand-600"
                    : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                }`}
              >
                {doneDays.has(d.id) ? "✓ " : selected ? "☑ " : ""}
                {d.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-gray-700">เลือกเวลา</span>
        <div className="grid grid-cols-2 gap-2">
          {(["EARLY", "LATE"] as const).map((slot) => (
            <button
              key={slot}
              type="button"
              onClick={() => setTimeSlot(slot)}
              className={`w-full rounded-md border px-4 py-2.5 text-sm font-medium text-center ${
                timeSlot === slot
                  ? "bg-brand-600 text-white border-brand-600"
                  : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
              }`}
            >
              {mixedTimes ? (
                <span className="flex flex-col items-center leading-tight">
                  <span>{slot === "EARLY" ? "รอบแรก" : "รอบสอง"}</span>
                  <span className="text-xs font-normal opacity-80">{slotTimes(slot).join(" / ")} น.</span>
                </span>
              ) : (
                `${slotTimes(slot)[0]} น.`
              )}
            </button>
          ))}
        </div>
      </div>

      {similar && (
        <IdentityConfirm
          typedName={name}
          players={similar}
          busy={loading}
          onPick={(p) => resolveIdentity({ athleteId: p.id })}
          onCreateNew={() => resolveIdentity({ confirmNewPlayer: true })}
          onCancel={() => setSimilar(null)}
        />
      )}

      <button
        type="submit"
        disabled={loading || selectedDays.size === 0}
        className="w-full rounded-md bg-brand-600 text-white px-4 py-2.5 text-sm font-medium hover:bg-brand-700 disabled:opacity-50"
      >
        {loading
          ? "กำลังลง..."
          : selectedDays.size > 1
            ? `ลงชื่อ ${selectedDays.size} วัน`
            : "ลงชื่อ"}
      </button>

      <Toast message={message} onDone={clearMessage} />
      {doneDays.size > 0 && days.some((d) => !doneDays.has(d.id)) && (
        <p className="text-xs text-gray-400">
          มาอีกวันด้วยใช่ไหมครับ? เลือกวันที่เหลือแล้วกด &quot;ลงชื่อ&quot; ได้เลย (ไม่ต้องพิมพ์ชื่อใหม่)
        </p>
      )}
    </form>
  );
}
