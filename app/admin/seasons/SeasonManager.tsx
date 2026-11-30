"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { thaiSeasonDate } from "@/lib/seasons";
import { SEASON_THEMES, seasonTheme } from "@/lib/seasonThemes";
import ThemePicker from "./ThemePicker";

export interface SeasonView {
  id: number;
  label: string;
  /** YYYY-MM-DD; null = from the beginning. */
  start: string | null;
  /** The last day that counts; null = no end set. */
  lastDay: string | null;
  status: "ended" | "running" | "upcoming";
  summaryOpen: boolean;
  /** Palette key. */
  theme: string;
  /** The player pages wear (or will wear) this season's palette. */
  themed: boolean;
}

/** What a button is about to do, held until the admin confirms it. */
interface Pending {
  text: string;
  method: "POST" | "PATCH" | "DELETE";
  body: Record<string, unknown>;
}

const STATUS = {
  ended: { label: "จบแล้ว", cls: "bg-gray-100 text-gray-600" },
  running: { label: "กำลังเล่น", cls: "bg-green-100 text-green-800" },
  upcoming: { label: "ยังไม่เริ่ม", cls: "bg-amber-100 text-amber-800" },
} as const;

const BTN = "min-h-11 rounded-lg border px-4 text-sm font-semibold disabled:opacity-50";
const PLAIN = `${BTN} border-gray-300 text-gray-700`;
const PRIMARY = `${BTN} border-brand-600 bg-brand-600 text-white`;
const INPUT = "min-h-11 rounded-lg border border-gray-300 px-3 text-sm";

const thai = (day: string) => thaiSeasonDate(new Date(`${day}T00:00:00Z`));

export default function SeasonManager({ seasons, today }: { seasons: SeasonView[]; today: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  // Which card asked ("new" or a season id), so the question shows in place.
  const [pending, setPending] = useState<(Pending & { at: "new" | number }) | null>(null);
  const [error, setError] = useState<{ at: "new" | number; text: string } | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [newStart, setNewStart] = useState("");
  // Which season's palette is open, and the one being tried on there.
  const [dressing, setDressing] = useState<{ id: number; theme: string } | null>(null);
  // A new season starts on a palette no season has worn yet.
  const unworn = SEASON_THEMES.find((t) => !seasons.some((s) => s.theme === t.key)) ?? SEASON_THEMES[0];
  const [newTheme, setNewTheme] = useState<string | null>(null);
  const nextTheme = newTheme ?? unworn.key;

  async function send(at: "new" | number, p: Pending) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/seasons", {
        method: p.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(p.body),
      });
      if (res.ok) {
        setEditing(null);
        setNewStart("");
        setNewTheme(null);
        setDressing(null);
      } else {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setError({ at, text: j.error ?? "บันทึกไม่สำเร็จ" });
      }
    } catch {
      setError({ at, text: "เชื่อมต่อไม่ได้ ลองอีกครั้ง" });
    }
    setPending(null);
    setBusy(false);
    router.refresh();
  }

  function ask(at: "new" | number, p: Pending) {
    setError(null);
    setPending({ ...p, at });
  }

  const footer = (at: "new" | number) => (
    <>
      {pending?.at === at && (
        <div className="ui-msg flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
          <p className="text-sm text-amber-900">{pending.text}</p>
          <div className="flex gap-2">
            <button type="button" className={PRIMARY} disabled={busy} onClick={() => send(at, pending)}>
              {busy ? "กำลังบันทึก..." : "ยืนยัน"}
            </button>
            <button type="button" className={PLAIN} disabled={busy} onClick={() => setPending(null)}>
              ไม่ทำ
            </button>
          </div>
        </div>
      )}
      {error?.at === at && <p className="ui-msg text-sm text-red-600">{error.text}</p>}
    </>
  );

  const last = seasons[seasons.length - 1];

  return (
    <>
      <section className="flex flex-col gap-3 rounded-lg border border-brand-300 p-4">
        <h2 className="font-semibold">เริ่ม Season {last.id + 1}</h2>
        {last.status === "upcoming" ? (
          <p className="text-sm text-gray-500">
            ตั้ง {last.label} ไว้แล้ว เริ่ม {thai(last.start!)} · แก้วันหรือยกเลิกได้ด้านล่าง
          </p>
        ) : (
          <>
          <details className="rounded-lg border border-gray-200 p-3">
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <Swatch theme={nextTheme} /> โทนสี: <b>{seasonTheme(nextTheme).label}</b>
              <span className="ml-auto text-brand-700 underline">เลือก / ดูตัวอย่าง</span>
            </summary>
            <div className="pt-3">
              <ThemePicker
                value={nextTheme}
                onChange={(t) => {
                  setNewTheme(t);
                  setPending(null);
                }}
                label={`Season ${last.id + 1}`}
              />
            </div>
          </details>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm">
              วันเริ่ม
              <input
                type="date"
                className={INPUT}
                value={newStart}
                onChange={(e) => {
                  setNewStart(e.target.value);
                  setPending(null);
                }}
              />
            </label>
            <button
              type="button"
              className={PRIMARY}
              disabled={busy || !newStart}
              onClick={() =>
                ask("new", {
                  text:
                    `เริ่ม Season ${last.id + 1} วันที่ ${thai(newStart)} — ตั้งแต่วันนั้น EXP อันดับ เหรียญ และสถิติของทุกคนเริ่มนับ 0 (Level ไม่ลด)` +
                    (last.lastDay ? "" : ` และ ${last.label} จบก่อนหน้านั้น 1 วัน`) +
                    (newStart < today ? " · วันนี้เลยวันเริ่มแล้ว แต้มที่ได้ตั้งแต่วันนั้นจะย้ายไป Season ใหม่ทันที" : ""),
                  method: "POST",
                  body: { start: newStart, theme: nextTheme },
                })
              }
            >
              เริ่ม Season ใหม่
            </button>
          </div>
          </>
        )}
        {footer("new")}
      </section>

      {[...seasons].reverse().map((s) => (
        <section key={s.id} className="flex flex-col gap-3 rounded-lg border border-gray-200 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">{s.label}</h2>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS[s.status].cls}`}>
              {STATUS[s.status].label}
            </span>
          </div>
          <p className="text-sm text-gray-600">
            {s.start ? thai(s.start) : "ตั้งแต่เปิดก๊วน"} – {s.lastDay ? thai(s.lastDay) : "ยังไม่กำหนดวันจบ"}
          </p>

          {editing === s.id ? (
            <EditDates
              season={s}
              isLast={s.id === last.id}
              busy={busy}
              onCancel={() => {
                setEditing(null);
                setPending(null);
                setError(null);
              }}
              onSave={(start, lastDay) =>
                ask(s.id, {
                  text: `${s.label}: ${start ? thai(start) : "ตั้งแต่เปิดก๊วน"} – ${
                    lastDay ? thai(lastDay) : "ยังไม่กำหนดวันจบ"
                  } · Season ที่ติดกันจะเลื่อนตาม และ EXP เหรียญ Level ของทุกคนคิดใหม่ตามวันที่นี้`,
                  method: "PATCH",
                  body: { id: s.id, start, lastDay },
                })
              }
            />
          ) : (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={PLAIN} disabled={busy} onClick={() => { setEditing(s.id); setPending(null); }}>
                แก้วันเริ่ม / วันจบ
              </button>
              {s.id === last.id && s.status === "running" && s.lastDay !== today && (
                <button
                  type="button"
                  className={PLAIN}
                  disabled={busy}
                  onClick={() =>
                    ask(s.id, {
                      text: `จบ ${s.label} วันนี้ (${thai(today)} เป็นวันสุดท้ายที่นับ) — ตั้งแต่พรุ่งนี้เล่นแล้วไม่ได้แต้ม จนกว่าจะเริ่ม Season ใหม่`,
                      method: "PATCH",
                      body: { id: s.id, start: s.start, lastDay: today },
                    })
                  }
                >
                  จบวันนี้
                </button>
              )}
              {s.id === last.id && s.lastDay && s.status !== "upcoming" && (
                <button
                  type="button"
                  className={PLAIN}
                  disabled={busy}
                  onClick={() =>
                    ask(s.id, {
                      text: `เปิด ${s.label} ต่อ ไม่กำหนดวันจบ — วันที่เล่นหลัง ${thai(s.lastDay!)} จะนับแต้มให้ด้วย`,
                      method: "PATCH",
                      body: { id: s.id, start: s.start, lastDay: null },
                    })
                  }
                >
                  เปิดต่อ (ไม่กำหนดวันจบ)
                </button>
              )}
              {s.id === last.id && s.status === "upcoming" && (
                <button
                  type="button"
                  className={`${BTN} border-red-300 text-red-700`}
                  disabled={busy}
                  onClick={() =>
                    ask(s.id, {
                      text: `ยกเลิก ${s.label} ที่ยังไม่เริ่ม — ถ้า Season ก่อนหน้าต่อกันอยู่ จะกลับไปไม่มีวันจบ`,
                      method: "DELETE",
                      body: { id: s.id },
                    })
                  }
                >
                  ยกเลิก Season นี้
                </button>
              )}
            </div>
          )}

          {s.themed && (
            <div className="flex flex-col gap-3 border-t border-gray-100 pt-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Swatch theme={s.theme} /> โทนสี: <b>{seasonTheme(s.theme).label}</b>
                {dressing?.id !== s.id && (
                  <button type="button" className={`${PLAIN} ml-auto`} disabled={busy} onClick={() => setDressing({ id: s.id, theme: s.theme })}>
                    เปลี่ยน / ดูตัวอย่าง
                  </button>
                )}
              </div>
              {dressing?.id === s.id && (
                <>
                  <ThemePicker value={dressing.theme} onChange={(theme) => setDressing({ id: s.id, theme })} label={s.label} />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={PRIMARY}
                      disabled={busy || dressing.theme === s.theme}
                      onClick={() => send(s.id, { text: "", method: "PATCH", body: { id: s.id, theme: dressing.theme } })}
                    >
                      ใช้สีนี้กับ {s.label}
                    </button>
                    <button type="button" className={PLAIN} disabled={busy} onClick={() => setDressing(null)}>
                      ไม่เปลี่ยน
                    </button>
                  </div>
                  {s.status === "upcoming" && (
                    <p className="text-xs text-gray-500">ผู้เล่นเห็นสีนี้ตั้งแต่วันที่ {thai(s.start!)}</p>
                  )}
                </>
              )}
            </div>
          )}

          {s.status !== "upcoming" && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-gray-100 pt-3">
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={s.summaryOpen}
                  disabled={busy}
                  onChange={(e) =>
                    send(s.id, { text: "", method: "PATCH", body: { id: s.id, summaryOpen: e.target.checked } })
                  }
                />
                เปิดหน้าสรุปให้ผู้เล่นดู
              </label>
              {(s.summaryOpen || s.status === "ended") && (
                <Link href={`/leaderboard/summary?season=${s.id}`} className="text-sm font-semibold text-brand-700 underline">
                  ดูหน้าสรุป
                </Link>
              )}
            </div>
          )}
          {footer(s.id)}
        </section>
      ))}
    </>
  );
}

function Swatch({ theme }: { theme: string }) {
  return <span className="h-6 w-10 shrink-0 rounded" style={{ background: seasonTheme(theme).vars["--m-swatch"] }} />;
}

function EditDates({
  season,
  isLast,
  busy,
  onSave,
  onCancel,
}: {
  season: SeasonView;
  isLast: boolean;
  busy: boolean;
  onSave: (start: string | null, lastDay: string | null) => void;
  onCancel: () => void;
}) {
  const [start, setStart] = useState(season.start ?? "");
  const [end, setEnd] = useState(season.lastDay ?? "");
  // The first season has no start; only the last may go without an end.
  const ready = (season.start == null || start !== "") && (isLast || end !== "");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        {season.start != null && (
          <label className="flex flex-col gap-1 text-sm">
            วันเริ่ม
            <input type="date" className={INPUT} value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
        )}
        <label className="flex flex-col gap-1 text-sm">
          วันสุดท้ายที่นับ
          <input type="date" className={INPUT} value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
      </div>
      {isLast && <p className="text-xs text-gray-500">เว้นวันสุดท้ายว่างไว้ = ยังไม่กำหนดวันจบ</p>}
      <div className="flex gap-2">
        <button
          type="button"
          className={PRIMARY}
          disabled={busy || !ready}
          onClick={() => onSave(season.start == null ? null : start, end || null)}
        >
          บันทึกวัน
        </button>
        <button type="button" className={PLAIN} disabled={busy} onClick={onCancel}>
          ไม่แก้แล้ว
        </button>
      </div>
    </div>
  );
}
