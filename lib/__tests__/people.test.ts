import { describe, expect, it } from "vitest";
import { splitPeople } from "../people";

describe("splitPeople", () => {
  it("splits on commas", () => {
    expect(splitPeople("Umesh, Sarim, Asad")).toEqual(["Umesh", "Sarim", "Asad"]);
  });
  it("drops uncertainty marks", () => {
    expect(splitPeople("Umesh, Sarim(?), Saksham (?)")).toEqual(["Umesh", "Sarim", "Saksham"]);
  });
  it("splits on arrows", () => {
    expect(splitPeople("Sahib => Leah => Sarim, Hassan")).toEqual(["Sahib", "Leah", "Sarim", "Hassan"]);
  });
  it("skips placeholders and blanks", () => {
    expect(splitPeople("Ammar, others")).toEqual(["Ammar"]);
    expect(splitPeople("")).toEqual([]);
  });
  it("keeps group labels and dedupes", () => {
    expect(splitPeople("Family, Afnan, afnan")).toEqual(["Family", "Afnan"]);
    expect(splitPeople("The bois")).toEqual(["The bois"]);
  });
  it("splits on 'and' / '&'", () => {
    expect(splitPeople("Leah and Kyle & Sarim")).toEqual(["Leah", "Kyle", "Sarim"]);
  });
  it("counts both people in 'X (feat. Y)'", () => {
    expect(splitPeople("Umar (feat. Omar), Leah")).toEqual(["Umar", "Omar", "Leah"]);
    expect(splitPeople("Scooter (Sornali)")).toEqual(["Scooter (Sornali)"]);
  });
  it("resolves aliases", () => {
    expect(splitPeople("Hassan Baig, Leah")).toEqual(["Hassan", "Leah"]);
    expect(splitPeople("hassan baig, Hassan")).toEqual(["Hassan"]);
  });
});
