import { describe, expect, it } from "vitest";
import { formatWithWhom, parseCourses, semesterFor } from "../courses";
import type { DocBlock } from "../types";

const p = (text: string): DocBlock => ({ type: "paragraph", text });

const blocks: DocBlock[] = [
  p("BOOKMARK"),
  p("Page 78 (after: 2022-01-01)"),
  p("2021: First Year"),
  p("Spring/Summer:"),
  p("PSYC 203"),
  p("Fall:"),
  p("CPSC 231 with Umesh, Saksham"),
  p(""),
  p("2024: "),
  p("Winter:"),
  p("CPSC 471 (Custom Clicks) with Umesh, Umar"),
  p("Spring/Summer:"),
  p("Gigadat Internship"),
  p("2026:"),
  p("Spring/Summer:"),
  p("Internship Hunt (Unsuccessful)"),
  p("Fall:"),
  p("MUSI 307"),
  p("EVENTS"),
  p("2022"),
  { type: "table", rows: [["Name", "Date"]] },
];

describe("parseCourses", () => {
  const semesters = parseCourses(blocks);

  it("groups courses by year and term, splitting off who they were taken with", () => {
    expect(semesters).toEqual([
      { year: 2021, term: "Spring/Summer", courses: [{ name: "PSYC 203" }] },
      { year: 2021, term: "Fall", courses: [{ name: "CPSC 231", with: "Umesh, Saksham" }] },
      { year: 2024, term: "Winter", courses: [{ name: "CPSC 471 (Custom Clicks)", with: "Umesh, Umar" }] },
      { year: 2026, term: "Fall", courses: [{ name: "MUSI 307" }] },
    ]);
  });

  it("finds the semester for a month", () => {
    expect(semesterFor(semesters, 2021, 9)?.term).toBe("Fall");
    expect(semesterFor(semesters, 2021, 12)?.term).toBe("Fall");
    expect(semesterFor(semesters, 2024, 4)?.term).toBe("Winter");
    expect(semesterFor(semesters, 2024, 6)).toBeUndefined();
    expect(semesterFor(semesters, 2026, 7)).toBeUndefined();
  });
});

describe("formatWithWhom", () => {
  it("keeps comma-separated lists as written", () => {
    expect(formatWithWhom("Umesh, Umar, Scooter (Sornali)")).toBe("Umesh, Umar, Scooter (Sornali)");
    expect(formatWithWhom("Ali, Asad, Hassan Baig")).toBe("Ali, Asad, Hassan Baig");
  });

  it("adds commas to space-separated lists, keeping honorifics with the name", () => {
    expect(formatWithWhom("Umar Saksham Henry Ahsan Bhai")).toBe("Umar, Saksham, Henry, Ahsan Bhai");
    expect(formatWithWhom("Umesh Natesh")).toBe("Umesh, Natesh");
    expect(formatWithWhom("Umar")).toBe("Umar");
  });
});
