"use client";

import { useState, type CSSProperties } from "react";
import { rankThemeForLevel } from "@/lib/levels";
import { SEASON_THEMES, seasonTheme } from "@/lib/seasonThemes";

/** One level per rank, so the preview can show each rank's fixed colour. */
const SAMPLE_LEVELS = [2, 9, 15, 25];

const PX = "font-[family-name:var(--font-pixel-display)]";

/** Palette swatches with a live sample of the player pages underneath. */
export default function ThemePicker({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (key: string) => void;
  /** The season being dressed, e.g. "Season 3". */
  label: string;
}) {
  const [level, setLevel] = useState(9);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {SEASON_THEMES.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={t.key === value}
            onClick={() => onChange(t.key)}
            className={`flex min-h-11 flex-col gap-1.5 rounded-lg border-2 p-1.5 text-xs font-semibold ${
              t.key === value ? "border-brand-600 bg-brand-50 text-brand-800" : "border-gray-200 text-gray-600"
            }`}
          >
            <span className="h-9 w-full rounded" style={{ background: t.vars["--m-swatch"] }} />
            <span>
              {t.key === value && "✓ "}
              {t.label}
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
        ตัวอย่าง · ดูกับสีเลเวล (สีเลเวลไม่เปลี่ยนตามธีม)
        {SAMPLE_LEVELS.map((l) => (
          <button
            key={l}
            type="button"
            aria-pressed={l === level}
            onClick={() => setLevel(l)}
            className={`min-h-9 rounded-full border px-3 ${
              l === level ? "border-brand-600 bg-brand-50 font-semibold text-brand-800" : "border-gray-300"
            }`}
          >
            {rankThemeForLevel(l).icon} {rankThemeForLevel(l).title}
          </button>
        ))}
      </div>

      <ThemePreview themeKey={value} level={level} label={label} />
    </div>
  );
}

function ThemePreview({ themeKey, level, label }: { themeKey: string; level: number; label: string }) {
  const rank = rankThemeForLevel(level);
  return (
    <div
      className="overflow-hidden rounded-xl font-[family-name:var(--font-pixel-body)]"
      style={{ ...(seasonTheme(themeKey).vars as CSSProperties), background: "var(--m-page)" }}
      aria-label="ตัวอย่างหน้าผู้เล่น"
    >
      <div className="mx-auto grid max-w-[480px] gap-3 p-4">
        <div className="pixel-frame m-panel flex items-center gap-3 border-2 border-(--m-line) p-3">
          <span
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-(--m-inset) text-xl"
            style={{ border: `3px solid ${rank.accent}`, boxShadow: `0 0 10px ${rank.accent}77` }}
          >
            🏸
          </span>
          <span className="font-bold text-white">ชื่อผู้เล่น</span>
          <span className="rounded border border-(--m-line) bg-(--m-inset) px-2 py-0.5 text-[11px] text-(--m-soft)">มือ N-</span>
        </div>

        <div className="pixel-frame flex flex-col gap-2.5 border-2 border-(--m-line-strong) p-4" style={{ background: "var(--m-hero)" }}>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`${PX} text-[18px]`} style={{ color: rank.accent, textShadow: `0 0 10px ${rank.accent}99` }}>
              Lv.{level}
            </span>
            <span
              className="rounded-sm bg-(--m-well) px-2 py-1 text-xs font-bold"
              style={{ color: rank.accent, border: `1px solid ${rank.accent}88` }}
            >
              {rank.icon} {rank.title}
            </span>
            <span className="ml-auto flex items-center gap-1.5 text-xs text-(--m-soft)">
              <span className="rounded-sm bg-amber-300 px-1.5 text-[10px] font-bold text-[#2a0d10]">{label}</span>
              840 EXP
            </span>
          </div>
          <div className="h-3.5 overflow-hidden rounded-sm border-2 border-(--m-line-strong) bg-(--m-well)">
            <div
              className="h-full w-2/3"
              style={{ backgroundImage: `repeating-linear-gradient(90deg, ${rank.accent} 0 6px, ${rank.accentDim} 6px 8px)` }}
            />
          </div>
          <p className="text-[11px] text-(--m-muted)">อีก 105 EXP ถึง Lv.{level + 1}</p>
        </div>

        <p className="text-sm font-bold text-white">
          สถิติ <span className="text-[11px] font-normal text-(--m-muted)">· {label}</span>
        </p>
        <div className="grid grid-cols-3 gap-2">
          {[
            ["12", "ชนะ", "#6fdc9a"],
            ["8", "แพ้", "#f2e3e3"],
            ["62%", "อัตราชนะ", rank.accent],
          ].map(([v, l, color]) => (
            <div key={l} className="flex flex-col items-center gap-1 rounded border border-(--m-line) bg-(--m-panel) py-2.5">
              <span className={`${PX} text-[15px]`} style={{ color }}>{v}</span>
              <span className="text-[10.5px] text-(--m-muted)">{l}</span>
            </div>
          ))}
        </div>

        <div
          className="flex items-center gap-3 rounded border border-[#6fdc9a] px-3 py-2 text-[13px]"
          style={{ background: "linear-gradient(90deg, var(--m-panel), var(--m-done))" }}
        >
          🎯 <span className="font-semibold text-white">เควสที่สำเร็จ</span>
          <span className="ml-auto font-bold text-[#6fdc9a]">สำเร็จ +300</span>
        </div>

        <div className="flex flex-col rounded border border-(--m-line) bg-(--m-panel) text-[13px]">
          {[["4", "ผู้เล่น A", "12,620"], ["5", "ผู้เล่น B", "11,155"]].map(([n, name, exp]) => (
            <div key={n} className="flex items-center gap-3 border-b border-(--m-line) px-3 py-2 last:border-b-0">
              <span className={`${PX} text-[11px] text-(--m-faint)`}>{n}</span>
              <span className="font-semibold text-(--m-link)">{name}</span>
              <span className="ml-auto text-(--m-soft)">{exp} EXP</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
