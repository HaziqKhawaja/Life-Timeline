import type { DocBlock, DocTab, MediaRef } from "./types";

/**
 * Stand-in for the Google Doc until the Docs API is wired up. Same shape the
 * API adapter will produce, so mock data goes through the real parser.
 * The first rows of each table are copied from the real doc; the rest is filler.
 */

// Deterministic PRNG so server and client renders agree.
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const MONTHS = ["Jan", "Feb", "March", "April", "May", "June", "July", "Aug", "Sept", "Oct", "Nov", "Dec"];
const fmt = (y: number, m: number, d: number) => `${MONTHS[m - 1]} ${d} ${y}`;

function yearTable(year: number, header: string[], rows: string[][]): DocBlock[] {
  return [
    { type: "paragraph", text: String(year) },
    { type: "table", rows: [header, ...rows] },
    { type: "paragraph", text: "" },
  ];
}

// ---------- Animes Watched ----------
const ANIME_HEADER = ["Name", "Date/Season"];
const anime: DocBlock[] = [
  ...yearTable(2021, ANIME_HEADER, [
    ["Naruto", "April 2021 - June 2021 (Spring)"],
    ["Naruto Shippuden ", "June 2021 - Sept 2021 (Summer)"],
    ["Death Note", "Oct 2021 - Nov 2021"],
  ]),
  ...yearTable(2022, ANIME_HEADER, [
    ["Hunter x Hunter", "April 2022 - May 2022"],
    ["One Piece Pre-timeskip", "May 2022 - Sept 2022"],
    ["One Piece", ""],
  ]),
  ...yearTable(2025, ANIME_HEADER, [
    ["Frieren", "Jan 2025 - Feb 2025"],
    ["Vinland Saga", "Fall 2025"],
  ]),
  ...yearTable(2026, ANIME_HEADER, [
    ["Mob Psycho 100", "Jan 10 2026 - Feb 21 2026"],
    ["Jujutsu Kaisen", "March 2026 - April 2026"],
    ["Steins;Gate", "May 3 2026 - May 30 2026"],
    ["Cowboy Bebop", "July 2026"],
    ["Attack on Titan", "Aug 15 2026 - Oct 20 2026"],
    ["Devil Judge (drama)", "Sept 4 2026 - Nov 2 2026"],
  ]),
];

// ---------- Uni ----------
const UNI_HEADER = ["Name/Location(s)", "People", "Date", "Category/Notes"];
const uniFiller = (() => {
  const r = rng(7);
  const places = ["Jollibee", "Library study session", "D6 Tabletop Cafe", "Mac Hall", "Volleyball drop-in", "Ramen night", "Board games", "Midterm cram"];
  const people = ["Umesh, Sarim", "Ali, Saksham", "Asad", "Sarim, Hassan", "Leah", "Umesh, Sarim, Asad"];
  const notes = ["", "", "Food", "BK Hangout/, Codenames rematch", "BK Hangout/, Lost at Catan again", "Food & BK Hangout/, Great ramen"];
  const rows: string[][] = [];
  for (let m = 9; m <= 11; m++) {
    for (let d = 8; d <= 28; d += 1 + Math.floor(r() * 4)) {
      rows.push([places[Math.floor(r() * places.length)], people[Math.floor(r() * people.length)], fmt(2026, m, d), notes[Math.floor(r() * notes.length)]]);
    }
  }
  return rows;
})();
const coursePara = (text: string): DocBlock => ({ type: "paragraph", text });
const uni: DocBlock[] = [
  ...[
    "2025:",
    "Winter:",
    "Gigadat Internship",
    "Fall:",
    "CPSC 441 with Umar",
    "CPSC 409 with Umar",
    "2026:",
    "Winter:",
    "CPSC 559 with Umar, Saksham",
    "SENG 513 with Alex",
    "Spring/Summer:",
    "Internship Hunt (Unsuccessful)",
    "Fall:",
    "CPSC 571 with Janet",
    "MUSI 307",
    "EVENTS",
    "Category list:",
    "BK Hangout",
    "Food",
    "Career",
    "Shopping",
    "Movie",
  ].map(coursePara),
  ...yearTable(2026, UNI_HEADER, [
    ["First Day Uni", "Sahib => Leah => Sarim, Hassan", "Sept 1 2026", "Won Mac Hall $10 voucher"],
    ["Devil Judge Episode", "Ali, Saksham", "Sept 4 2026", ""],
    ["Devil Judge Episode", "Ali, Saksham", "Sept 5 2026", ""],
    ["D6 Tabletop Cafe", "Umesh, Sarim, Asad", "Sept 6 2026", "BK Hangout/, Started the Codenames Saga"],
    ["Jollibee", "Umesh, Sarim", "Sept 6 2026", "Food & BK Hangout"],
    ["Costco", "Mom", "Sept 8 2026", "Shopping"],
    ["Fall Reading Week", "", "Oct 12 2026 - Oct 16 2026", ""],
    ...uniFiller,
  ]),
];

// ---------- Walking Seasons ----------
const WALK_HEADER = ["Route", "People", "Category/Stats", "Media", "Date"];
function walkingYear(year: number, seed: number, fromMonth: number, toMonth: number): string[][] {
  const r = rng(seed);
  const routes = [["Fitpark", "Workout"], ["Stony Trail Left", "Run"], ["Stony Trail Right", "Walk"], ["River loop", "Walk · 6.2 km"], ["Nose Hill", "Hike"], ["", "Walk · 21,400 steps"], ["", "Walk · 9,800 steps"], ["Bow River pathway", "Bike"]];
  const people = ["", "", "", "Ammar", "Sarim"];
  const rows: string[][] = [];
  for (let m = fromMonth; m <= toMonth; m++) {
    for (let d = 1 + Math.floor(r() * 3); d <= 28; d += 2 + Math.floor(r() * 4)) {
      const [route, cat] = routes[Math.floor(r() * routes.length)];
      rows.push([route, people[Math.floor(r() * people.length)], cat, "", `${MONTHS[m - 1]} ${d}${r() < 0.3 ? "," : ""} ${year}`]);
    }
  }
  return rows;
}
/** Attach a placeholder photo to the Media cell of roughly `share` of each table's rows. */
function withMockPhotos(blocks: DocBlock[], seed: number, mediaCol: number, share: number): DocBlock[] {
  const r = rng(seed);
  return blocks.map((b, bi) => {
    if (b.type !== "table") return b;
    const media: MediaRef[][][] = b.rows.map((row, ri) =>
      row.map((_, ci) => (ri > 0 && ci === mediaCol && r() < share ? [{ kind: "mock", seed: `${seed}-${bi}-${ri}` }] : [])),
    );
    return { ...b, media };
  });
}

const walking: DocBlock[] = withMockPhotos([
  ...yearTable(2018, WALK_HEADER, [
    ["Fitpark", "", "Workout", "", "July 2 2018"],
    ["Stony Trail Left", "", "Run", "", "July 14 2018"],
    ["Stony Trail Left", "", "Run", "", "July 17, 2018"],
    ["Fitpark", "Ammar", "Workout", "", "July 19 2018"],
    ["Fitpark", "", "Workout", "", "July 23 2018"],
    ...walkingYear(2018, 3, 8, 9),
  ]),
  ...yearTable(2025, WALK_HEADER, walkingYear(2025, 11, 5, 9)),
  ...yearTable(2026, WALK_HEADER, walkingYear(2026, 19, 4, 10)),
], 5, 3, 0.15);

// ---------- Gaming ----------
const GAME_HEADER = ["Game", "People", "Date"];
const gaming: DocBlock[] = [
  ...["Csgo", "Valorant", "Muck", "EVENTS"].map(coursePara),
  ...yearTable(2020, GAME_HEADER, [
    ["CSGO", "Ammar", "December 17, 2020"],
    ["Valorant", "Ammar, Rafee", "December 20, 2020"],
    ["Brawlhalla", "Ammar, Abhay", "December 25, 2020"],
  ]),
  ...yearTable(2026, GAME_HEADER, [
    ["Codenames", "Umesh, Sarim(?), Saksham(?)", "Sept 7 2026"],
    ["Codenames", "Saksham, Sarim, Aghilan", "Sept 10 2026"],
    ["Muck", "Umar, Aghilan, Ali, Sarim", "Sept 18 2026"],
    ["Muck", "Ali, Saksham(?)", "Sept 19 2026"],
    ["CS2", "Umesh, Sahib, Umar, Sarim", "Sept 30 2026"],
  ]),
];

export const mockTabs: DocTab[] = [
  { title: "Walking Seasons", blocks: walking },
  { title: "Uni", blocks: uni },
  { title: "Animes Watched", blocks: anime },
  { title: "Gaming Timeline", blocks: gaming },
];
