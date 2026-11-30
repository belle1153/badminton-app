import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { rankThemeForLevel } from "./levels";
import { addSeason, editSeason, makeSeason, removeSeason, SEASONS } from "./seasons";
import { isThemeKey, oklchHex, SEASON_THEMES, seasonTheme } from "./seasonThemes";

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const hexes = (css: string) => css.match(/#[0-9a-f]{6}/g)!;

describe("season palettes", () => {
  it("have unique keys, ruby first", () => {
    expect(new Set(SEASON_THEMES.map((t) => t.key)).size).toBe(SEASON_THEMES.length);
    expect(SEASON_THEMES[0].key).toBe("ruby");
  });

  it.each(SEASON_THEMES.map((t) => [t.key, t.vars] as const))("%s: text is readable", (_, v) => {
    const grounds = [v["--m-panel"], v["--m-inset"], v["--m-well"], v["--m-upcoming"], v["--m-done"], ...hexes(v["--m-card"])];
    for (const g of grounds) for (const k of ["soft", "muted", "faint", "link"] as const) {
      expect(contrast(v[`--m-${k}`], g)).toBeGreaterThan(4.5);
    }
    // Text straight on the page (the first colour is the glow, blended in).
    for (const g of hexes(v["--m-page"]).slice(1)) expect(contrast(v["--m-muted"], g)).toBeGreaterThan(3.9);
    for (const g of hexes(v["--m-hero"])) expect(contrast(v["--m-muted"], g)).toBeGreaterThan(4.5);
  });

  it.each(SEASON_THEMES.map((t) => [t.key, t.vars] as const))("%s: every rank colour shows", (_, v) => {
    for (const level of [1, 5, 15, 30]) {
      const { accent } = rankThemeForLevel(level);
      expect(contrast(accent, v["--m-panel"])).toBeGreaterThan(3.5);
      expect(contrast(accent, v["--m-well"])).toBeGreaterThan(4.5);
      expect(contrast(accent, hexes(v["--m-hero"])[1])).toBeGreaterThan(3);
    }
  });

  it("globals.css carries ruby as the default", () => {
    const css = readFileSync("app/globals.css", "utf8");
    for (const [k, val] of Object.entries(SEASON_THEMES[0].vars)) {
      if (k !== "--m-swatch" && val.startsWith("#")) expect(css).toContain(`${k}: ${val};`);
    }
  });

  it("converts OKLCH, and falls back on unknown keys", () => {
    expect(oklchHex(1, 0, 0)).toBe("#ffffff");
    expect(oklchHex(0.628, 0.2577, 29.23)).toBe("#ff0000");
    expect(seasonTheme("gone").key).toBe("ruby");
    expect(isThemeKey("ocean")).toBe(true);
    expect(isThemeKey(1)).toBe(false);
  });
});

describe("a season's palette", () => {
  it("is ruby unless chosen, and survives every date edit", () => {
    expect(makeSeason(1, null, null).theme).toBe("ruby");
    const r = addSeason(SEASONS, new Date("2027-03-01T00:00:00Z"), "ocean");
    if ("error" in r) throw new Error(r.error);
    expect(r.seasons.map((s) => s.theme)).toEqual(["ruby", "ruby", "ocean"]);
    const e = editSeason(r.seasons, 3, new Date("2027-04-01T00:00:00Z"), null);
    if ("error" in e) throw new Error(e.error);
    expect(e.seasons[2].theme).toBe("ocean");
    const x = removeSeason(r.seasons, 3, new Date("2026-12-01T00:00:00Z"));
    expect("seasons" in x && x.seasons.length).toBe(2);
  });
});
