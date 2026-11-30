import { describe, expect, it } from "vitest";
import { schoolYearLabel } from "../schoolYear";

describe("schoolYearLabel", () => {
  it("is Grade 9 before Sept 2018", () => {
    expect(schoolYearLabel(2018, 8)).toBe("Grade 9");
    expect(schoolYearLabel(2015, 1)).toBe("Grade 9");
  });
  it("switches stage in September", () => {
    expect(schoolYearLabel(2018, 9)).toBe("Grade 10");
    expect(schoolYearLabel(2019, 8)).toBe("Grade 10");
    expect(schoolYearLabel(2019, 9)).toBe("Grade 11");
    expect(schoolYearLabel(2020, 9)).toBe("Grade 12");
    expect(schoolYearLabel(2021, 8)).toBe("Grade 12");
  });
  it("counts university years from Sept 2021", () => {
    expect(schoolYearLabel(2021, 9)).toBe("Year 1");
    expect(schoolYearLabel(2022, 9)).toBe("Year 2");
    expect(schoolYearLabel(2026, 11)).toBe("Year 6");
    expect(schoolYearLabel(2027, 8)).toBe("Year 6");
  });
});
