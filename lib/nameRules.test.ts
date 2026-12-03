import { describe, expect, it } from "vitest";
import { blocksNewName, isEnglishName } from "./nameRules";

describe("isEnglishName", () => {
  it("accepts the English names already on the roster, symbols and all", () => {
    for (const name of [
      "Bank",
      "A",
      "Mos (King)",
      "Ice Thanakit (FB)",
      "Newwwwwww(FB)",
      "Aun+",
      "R-Nont",
      "Jele'",
      "P'J (YW)",
      "Mr.Peng",
      "  Bank  ",
    ]) {
      expect(isEnglishName(name), name).toBe(true);
    }
  });

  it("accepts the curly apostrophe phones type for '", () => {
    expect(isEnglishName("P’Note")).toBe(true);
    expect(isEnglishName("‘Tee")).toBe(true);
  });

  it("rejects Thai, even mixed in with English", () => {
    for (const name of ["คุณเอก", "พี่หมอ", "Noah หัวใจติดดิน", "Bank (เมา)", "นุ้ย (เฟรม)"]) {
      expect(isEnglishName(name), name).toBe(false);
    }
  });

  it("rejects emoji and look-alike full-width letters", () => {
    expect(isEnglishName("🏸 Tee")).toBe(false);
    expect(isEnglishName("Ｂank")).toBe(false);
  });

  it("needs at least one letter", () => {
    expect(isEnglishName("")).toBe(false);
    expect(isEnglishName("   ")).toBe(false);
    expect(isEnglishName("123")).toBe(false);
    expect(isEnglishName("(FB)")).toBe(true);
  });
});

describe("blocksNewName", () => {
  const list = [{ name: "คุณเอก" }, { name: "Noah หัวใจติดดิน" }];

  it("stops a new Thai name", () => {
    expect(blocksNewName("บอส", false, list)).toBe(true);
  });

  it("lets an existing Thai name through when picked or typed in full", () => {
    expect(blocksNewName("คุณเอก", true, [])).toBe(false);
    expect(blocksNewName(" คุณเอก ", false, list)).toBe(false);
    expect(blocksNewName("noah หัวใจติดดิน", false, list)).toBe(false);
  });

  it("never stops English or an empty box", () => {
    expect(blocksNewName("Boss", false, [])).toBe(false);
    expect(blocksNewName("", false, [])).toBe(false);
  });
});
