import { describe, it, expect } from "vitest";
import { normEmail, normPhone, normName, nameKey, normDate, normAmount, normBool, displayName } from "./normalize";

describe("normEmail", () => {
  it("trims and lowercases", () => expect(normEmail("  Maria.Lopez@Hotmail.com ")).toBe("maria.lopez@hotmail.com"));
  it("removes gmail dots and +tags, but only on gmail", () => {
    expect(normEmail("ma.ria.lopez+bloque@gmail.com")).toBe("marialopez@gmail.com");
    expect(normEmail("maria.lopez+x@googlemail.com")).toBe("marialopez@gmail.com");
    expect(normEmail("maria.lopez+x@outlook.com")).toBe("maria.lopez+x@outlook.com");
  });
  it("returns null instead of guessing", () => {
    for (const bad of ["", "no tengo", "-", "n/a", "pepe@gmail", "pepe @ gmail.com", "@gmail.com"]) expect(normEmail(bad)).toBeNull();
    expect(normEmail(null)).toBeNull();
  });
});

describe("normPhone", () => {
  it("accepts every format found in the sources", () => {
    for (const p of ["+34 612 345 678", "612345678", "0034612345678", "612-34-56-78", "(+34) 612 34 56 78", "612 345 678", "34612345678"])
      expect(normPhone(p)).toBe("+34612345678");
  });
  it("rejects wrong lengths and non-Spanish prefixes", () => {
    for (const bad of ["61234567", "5123456789", "+44 7700 900123", "abc", ""]) expect(normPhone(bad)).toBeNull();
  });
});

describe("names", () => {
  it("compares MARÍA LÓPEZ and maria lopez as equal", () => expect(normName("  MARÍA   LÓPEZ ")).toBe(normName("maria lopez")));
  it("a phone typed in the name field is not a name", () => { expect(normName("612 345 678")).toBeNull(); expect(normName("+34612345678")).toBeNull(); });
  it("nameKey uses first name + first surname", () => expect(nameKey("María López García")).toBe(nameKey("MARIA LOPEZ")));
  it("displayName fixes shouting but keeps accents", () => expect(displayName("MARÍA LÓPEZ")).toBe("María López"));
});

describe("normDate", () => {
  it("parses both formats to the same instant", () => {
    expect(normDate("2025-03-07 18:30")).toBe("2025-03-07T18:30:00");
    expect(normDate("07/03/2025 18:30")).toBe("2025-03-07T18:30:00");
    expect(normDate("07/03/2025")).toBe("2025-03-07T00:00:00");
  });
  it("rejects impossible dates instead of rolling over", () => {
    for (const bad of ["31/02/2025", "2025-13-01", "7/3/25", "", "ayer"]) expect(normDate(bad)).toBeNull();
  });
});

describe("normAmount / normBool", () => {
  it("handles decimal commas", () => { expect(normAmount("4,50")).toBe(4.5); expect(normAmount("110.00")).toBe(110); expect(normAmount("gratis")).toBeNull(); });
  it("unknown consent is not consent", () => { expect(normBool("Sí")).toBe(true); expect(normBool("no")).toBe(false); expect(normBool("")).toBeNull(); expect(normBool("quizás")).toBeNull(); });
});
