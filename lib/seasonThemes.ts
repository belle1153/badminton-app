/**
 * The colour palettes a มิชชั่นโคตรตึง season can wear; the admin picks one per
 * season on the Season page. Each palette is a full set of the `--m-*` CSS
 * variables (ruby's are also the defaults in globals.css).
 *
 * All but ruby are built from a hue at fixed OKLCH lightness, so every palette
 * keeps the same contrast: text and the four rank colours, which never change,
 * stay readable whatever the season wears (seasonThemes.test.ts checks it).
 */
export interface SeasonTheme {
  key: string;
  label: string;
  vars: Record<`--m-${string}`, string>;
}

/** Colours the palette's CSS variables are made from. */
interface Tones {
  glow: string;
  page: [string, string, string];
  hero: [string, string, string];
  card: [string, string];
  panel: string;
  inset: string;
  well: string;
  hover: string;
  upcoming: string;
  line: string;
  strong: string;
  soft: string;
  muted: string;
  faint: string;
  link: string;
  done: string;
}

/** OKLCH → sRGB hex, clipped to the gamut. */
export function oklchHex(L: number, C: number, hue: number): string {
  const a = C * Math.cos((hue * Math.PI) / 180);
  const b = C * Math.sin((hue * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return (
    "#" +
    [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ]
      .map((v) => Math.min(1, Math.max(0, v)))
      .map((v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))
      .map((v) => Math.round(v * 255).toString(16).padStart(2, "0"))
      .join("")
  );
}

/** `h` is the main hue, `h2` the second tone the gradients run into, `warm` the
 *  light at the top and the bright edges; `k` scales how vivid it all is. */
function tones(h: number, h2: number, warm: number, k = 1): Tones {
  const c = (L: number, C: number, hue = h) => oklchHex(L, C * k, hue);
  return {
    glow: c(0.7, 0.15, warm),
    page: [c(0.48, 0.14), c(0.44, 0.13), c(0.37, 0.11, h2)],
    hero: [c(0.45, 0.12), c(0.35, 0.1), c(0.26, 0.09, h2)],
    card: [c(0.39, 0.11), c(0.3, 0.09, h2)],
    panel: c(0.33, 0.095),
    inset: c(0.26, 0.07),
    well: c(0.21, 0.055),
    hover: c(0.41, 0.115),
    upcoming: c(0.36, 0.1),
    line: c(0.58, 0.11),
    strong: c(0.78, 0.13, warm),
    soft: c(0.92, 0.03),
    muted: c(0.9, 0.035),
    faint: c(0.8, 0.06),
    link: c(0.87, 0.09, warm),
    done: oklchHex(0.37, 0.05, 150),
  };
}

function theme(key: string, label: string, t: Tones): SeasonTheme {
  return {
    key,
    label,
    vars: {
      "--m-page": `radial-gradient(ellipse 120% 340px at 50% 0, ${t.glow}70, transparent), linear-gradient(180deg, ${t.page[0]} 0, ${t.page[1]} 520px, ${t.page[2]} 100%) ${t.page[2]}`,
      "--m-hero": `linear-gradient(150deg, ${t.hero[0]}, ${t.hero[1]} 50%, ${t.hero[2]})`,
      "--m-card": `linear-gradient(160deg, ${t.card[0]}, ${t.card[1]})`,
      "--m-swatch": `linear-gradient(135deg, ${t.glow} 0 18%, ${t.page[0]} 18% 45%, ${t.panel} 45% 75%, ${t.hero[2]} 75%)`,
      "--m-panel": t.panel,
      "--m-inset": t.inset,
      "--m-well": t.well,
      "--m-hover": t.hover,
      "--m-upcoming": t.upcoming,
      "--m-line": t.line,
      "--m-line-strong": t.strong,
      "--m-soft": t.soft,
      "--m-muted": t.muted,
      "--m-faint": t.faint,
      "--m-link": t.link,
      "--m-done": t.done,
    },
  };
}

export const SEASON_THEMES: SeasonTheme[] = [
  theme("ruby", "แดงทับทิม", {
    glow: "#f0743c",
    page: ["#c0303a", "#a31f33", "#7f162f"],
    hero: ["#a3303a", "#741830", "#4c0f30"],
    card: ["#892435", "#5e122e"],
    panel: "#691528",
    inset: "#500e24",
    well: "#3d081b",
    hover: "#8a2340",
    upcoming: "#7d1a2f",
    line: "#c25757",
    strong: "#f29a7a",
    soft: "#fbe0dc",
    muted: "#f6cfcb",
    faint: "#e6b0b2",
    link: "#ffc2a3",
    done: "#454030",
  }),
  theme("sunset", "ส้มอาทิตย์ตก", tones(42, 15, 75)),
  theme("gold", "ทองอำพัน", tones(75, 50, 90, 0.85)),
  theme("forest", "เขียวมรกต", tones(152, 180, 125)),
  theme("teal", "เขียวน้ำทะเล", tones(195, 230, 170)),
  theme("ocean", "น้ำเงินมหาสมุทร", tones(252, 275, 215)),
  theme("violet", "ม่วงอเมทิสต์", tones(298, 275, 330)),
  theme("sakura", "ชมพูซากุระ", tones(352, 325, 20)),
  theme("midnight", "กรมท่าราตรี", tones(268, 290, 80, 0.5)),
  theme("graphite", "เทาแกรไฟต์", tones(260, 260, 80, 0.14)),
];

export const DEFAULT_THEME = "ruby";

export function isThemeKey(v: unknown): v is string {
  return SEASON_THEMES.some((t) => t.key === v);
}

/** A palette by key; an unknown key (one removed later) wears the default. */
export function seasonTheme(key: string): SeasonTheme {
  return SEASON_THEMES.find((t) => t.key === key) ?? SEASON_THEMES[0];
}
