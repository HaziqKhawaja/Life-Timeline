import { describe, expect, it } from "vitest";
import { docJsonToTabs, extractDocId } from "../googleDoc";
import { parseDocTabs } from "../parseDoc";

const para = (...runs: object[]) => ({ paragraph: { elements: runs } });
const text = (content: string) => ({ textRun: { content } });
const cell = (...paras: object[]) => ({ content: paras });
const row = (...cells: object[]) => ({ tableCells: cells });
const table = (...rows: object[]) => ({ table: { tableRows: rows } });

const fixture = {
  title: "My Life",
  tabs: [
    {
      tabProperties: { tabId: "t.0", title: "Animes Watched" },
      documentTab: {
        body: {
          content: [
            { sectionBreak: { sectionStyle: {} } },
            para(text("2021\n")),
            table(
              row(cell(para(text("Name\n"))), cell(para(text("Date/Season\n")))),
              row(cell(para(text("Naruto\n"))), cell(para(text("April 2021 - June 2021\n")))),
              row(
                cell(para(text("Death Note\n")), para(text("(rewatch)\n"))),
                cell(para(text("Oct 2021\n"))),
              ),
              row(cell(para(text("One Piece\n"))), cell(para(text("\n")))),
            ),
            para(text("\n")),
          ],
        },
      },
      childTabs: [
        {
          tabProperties: { tabId: "t.0.1", title: "Uni" },
          documentTab: {
            body: {
              content: [
                { tableOfContents: { content: [] } },
                para(text("2022\n")),
                table(
                  row(cell(para(text("Name\n"))), cell(para(text("People\n"))), cell(para(text("Date\n")))),
                  row(
                    cell(para(text("Jollibee\n"))),
                    cell(
                      para(
                        { person: { personProperties: { name: "Umesh", email: "u@x.com" } } },
                        text(", "),
                        { person: { personProperties: { email: "s@x.com" } } },
                        text("\n"),
                      ),
                    ),
                    cell(para({ dateElement: { dateElementProperties: { displayText: "Sep 5, 2022" } } }, text("\n"))),
                  ),
                ),
              ],
            },
          },
        },
      ],
    },
    {
      tabProperties: { tabId: "t.1", title: "Walking Seasons" },
      documentTab: {
        body: {
          content: [
            para(text("2023\n")),
            table(
              row(cell(para(text("Route\n"))), cell(para(text("Season\n")))),
              row(
                cell(para(text("Park "), { richLink: { richLinkProperties: { title: "Map", uri: "u" } } }, text("\n"))),
                cell(para(text("Spring 2023\n"))),
              ),
            ),
          ],
        },
      },
    },
  ],
};

describe("docJsonToTabs", () => {
  it("converts tabs depth-first with child tabs after parents", () => {
    expect(docJsonToTabs(fixture)).toEqual([
      {
        title: "Animes Watched",
        blocks: [
          { type: "paragraph", text: "2021" },
          {
            type: "table",
            rows: [
              ["Name", "Date/Season"],
              ["Naruto", "April 2021 - June 2021"],
              ["Death Note\n(rewatch)", "Oct 2021"],
              ["One Piece", ""],
            ],
          },
          { type: "paragraph", text: "" },
        ],
      },
      {
        title: "Uni",
        blocks: [
          { type: "paragraph", text: "2022" },
          {
            type: "table",
            rows: [
              ["Name", "People", "Date"],
              ["Jollibee", "Umesh, s@x.com", "Sep 5, 2022"],
            ],
          },
        ],
      },
      {
        title: "Walking Seasons",
        blocks: [
          { type: "paragraph", text: "2023" },
          {
            type: "table",
            rows: [
              ["Route", "Season"],
              ["Park Map", "Spring 2023"],
            ],
          },
        ],
      },
    ]);
  });

  it("falls back to doc.body when there are no tabs", () => {
    const legacy = { title: "Old Doc", body: { content: [para(text("2020\n"))] } };
    expect(docJsonToTabs(legacy)).toEqual([
      { title: "Old Doc", blocks: [{ type: "paragraph", text: "2020" }] },
    ]);
  });

  it("never throws on missing fields", () => {
    expect(docJsonToTabs({ tabs: [{}] })).toEqual([{ title: "", blocks: [] }]);
    expect(docJsonToTabs(null)).toEqual([{ title: "", blocks: [] }]);
  });

  it("includes nested table text in a cell", () => {
    const doc = {
      tabs: [
        {
          tabProperties: { title: "T" },
          documentTab: {
            body: {
              content: [
                table(row(cell(para(text("a\n")), table(row(cell(para(text("inner\n")))))))),
              ],
            },
          },
        },
      ],
    };
    expect(docJsonToTabs(doc)[0].blocks).toEqual([{ type: "table", rows: [["a\ninner"]] }]);
  });

  it("feeds parseDocTabs end to end", () => {
    const data = parseDocTabs(docJsonToTabs(fixture));
    expect(data.tabs).toEqual(["Animes Watched", "Uni", "Walking Seasons"]);
    const naruto = data.entries.find((e) => e.title === "Naruto");
    expect(naruto).toMatchObject({ tab: "Animes Watched", start: "2021-04-01", end: "2021-06-30" });
    const dn = data.entries.find((e) => e.title.startsWith("Death Note"));
    expect(dn?.fields[0].value).toBe("Death Note, (rewatch)");
    const uni = data.entries.find((e) => e.tab === "Uni");
    expect(uni).toMatchObject({ title: "Jollibee", start: "2022-09-05" });
    expect(data.undated.map((u) => u.title)).toContain("One Piece");
  });
});

describe("extractDocId", () => {
  it("returns a bare ID unchanged", () => {
    expect(extractDocId(" 1AbC_d-9 ")).toBe("1AbC_d-9");
  });
  it("extracts from URLs", () => {
    expect(extractDocId("https://docs.google.com/document/d/1AbC_d-9/edit?tab=t.0")).toBe("1AbC_d-9");
    expect(extractDocId("https://docs.google.com/document/u/0/d/1AbC_d-9/edit")).toBe("1AbC_d-9");
  });
});
