/**
 * School stage for a given month. A school year runs September to August:
 * Sept 2018–Aug 2019 is Grade 10, through Grade 12 (2020–21), then university
 * Year 1 from Sept 2021 onwards. Everything before Sept 2018 is Grade 9.
 */
export function schoolYearLabel(year: number, month: number): string {
  // Calendar year in which this school year started.
  const startYear = month >= 9 ? year : year - 1;
  const n = startYear - 2018; // 0 = Grade 10
  if (n < 0) return "Grade 9";
  if (n <= 2) return `Grade ${10 + n}`;
  return `Year ${n - 2}`;
}
