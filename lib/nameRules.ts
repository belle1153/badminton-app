/**
 * New players must sign up with an English name (ผู้จัดขอ 2026-12-03): the same
 * person typed "บอส" one day and "Boss" the next and became two players, with
 * their EXP, coins and history split between them.
 *
 * Only NEW names are checked. The 21 Thai names already on the roster stay
 * usable — picking (or typing) your existing name still signs you up — so no
 * one's history is cut off; the admin can rename them in ข้อมูลผู้เล่น.
 */

/**
 * Plain keyboard characters only (printable ASCII: letters, digits, space and
 * the punctuation the roster already uses — "Mos (King)", "Aun+", "R-Nont",
 * "P'J (YW)", "Mr.Peng") plus the curly quotes a phone types for ', and at least
 * one A–Z letter. Thai, emoji and full-width look-alikes fail.
 */
export function isEnglishName(name: string): boolean {
  const n = name.trim();
  return /[A-Za-z]/.test(n) && /^[\x20-\x7E‘’]+$/.test(n);
}

/** Shown to admins when a new or renamed player isn't English. */
export const ENGLISH_NAME_ERROR = "ชื่อต้องเป็นภาษาอังกฤษ (A–Z) ครับ";

/** Shown to players signing up: also points returning players to their old name. */
export const ENGLISH_NAME_HINT =
  "ลงชื่อเป็นภาษาอังกฤษเท่านั้นครับ (เช่น Bank, Ploy (FB)) · เคยลงชื่อแล้ว เลือกชื่อเดิมจากรายการได้เลย";

/**
 * Sign-up forms: should the typed name be stopped before it's sent? Not when a
 * name was picked from the list, or the text is exactly one of the suggestions
 * (an existing Thai name typed in full) — only a new non-English name.
 */
export function blocksNewName(
  name: string,
  picked: boolean,
  suggestions: { name: string }[]
): boolean {
  const n = name.trim();
  if (!n || picked || isEnglishName(n)) return false;
  return !suggestions.some((s) => s.name.toLowerCase() === n.toLowerCase());
}
