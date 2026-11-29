import { GoogleAuth } from "google-auth-library";
import type { DocBlock, DocTab } from "./types";

/* Narrow views of the Docs API `documents.get` response (only what we read). */
interface TextRun {
  content?: string;
}
interface ParagraphElement {
  textRun?: TextRun;
  person?: { personProperties?: { name?: string; email?: string } };
  richLink?: { richLinkProperties?: { title?: string } };
  dateElement?: { dateElementProperties?: { displayText?: string } };
}
interface StructuralElement {
  paragraph?: { elements?: ParagraphElement[] };
  table?: { tableRows?: { tableCells?: { content?: StructuralElement[] }[] }[] };
  sectionBreak?: unknown;
  tableOfContents?: unknown;
}
interface Body {
  content?: StructuralElement[];
}
interface ApiTab {
  tabProperties?: { title?: string };
  documentTab?: { body?: Body };
  childTabs?: ApiTab[];
}
interface ApiDocument {
  title?: string;
  body?: Body;
  tabs?: ApiTab[];
}

function elementText(el: ParagraphElement): string {
  if (el.textRun) return el.textRun.content ?? "";
  if (el.person) {
    const p = el.person.personProperties;
    return p?.name || p?.email || "";
  }
  if (el.richLink) return el.richLink.richLinkProperties?.title ?? "";
  if (el.dateElement) return el.dateElement.dateElementProperties?.displayText ?? "";
  return "";
}

function paragraphText(elements: ParagraphElement[] | undefined): string {
  return (elements ?? []).map(elementText).join("").replace(/\n$/, "");
}

/** Text of a table cell: paragraphs (and nested table text) joined with "\n", trimmed. */
function cellText(content: StructuralElement[] | undefined): string {
  const parts: string[] = [];
  for (const el of content ?? []) {
    if (el.paragraph) parts.push(paragraphText(el.paragraph.elements));
    else if (el.table) {
      for (const row of el.table.tableRows ?? []) {
        for (const cell of row.tableCells ?? []) {
          const t = cellText(cell.content);
          if (t) parts.push(t);
        }
      }
    }
  }
  return parts.join("\n").trim();
}

function bodyToBlocks(body: Body | undefined): DocBlock[] {
  const blocks: DocBlock[] = [];
  for (const el of body?.content ?? []) {
    if (el.paragraph) {
      blocks.push({ type: "paragraph", text: paragraphText(el.paragraph.elements) });
    } else if (el.table) {
      blocks.push({
        type: "table",
        rows: (el.table.tableRows ?? []).map((row) =>
          (row.tableCells ?? []).map((cell) => cellText(cell.content)),
        ),
      });
    }
    // sectionBreak, tableOfContents and unknown elements are skipped.
  }
  return blocks;
}

function walkTabs(tabs: ApiTab[], out: DocTab[]): void {
  for (const tab of tabs) {
    out.push({
      title: tab.tabProperties?.title ?? "",
      blocks: bodyToBlocks(tab.documentTab?.body),
    });
    walkTabs(tab.childTabs ?? [], out);
  }
}

/** Convert a `documents.get?includeTabsContent=true` response into DocTab[]. */
export function docJsonToTabs(doc: unknown): DocTab[] {
  const d = (doc && typeof doc === "object" ? doc : {}) as ApiDocument;
  if (Array.isArray(d.tabs)) {
    const out: DocTab[] = [];
    walkTabs(d.tabs, out);
    return out;
  }
  return [{ title: d.title ?? "", blocks: bodyToBlocks(d.body) }];
}

/** Accepts a bare doc ID or a full docs.google.com URL. */
export function extractDocId(input: string): string {
  const s = input.trim();
  const m = s.match(/\/document\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : s;
}

export function googleConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
      process.env.GOOGLE_PRIVATE_KEY &&
      process.env.GOOGLE_DOC_ID,
  );
}

export async function fetchDocTabs(): Promise<DocTab[]> {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const rawKey = process.env.GOOGLE_PRIVATE_KEY;
  const rawDoc = process.env.GOOGLE_DOC_ID;
  if (!email || !rawKey || !rawDoc) {
    throw new Error(
      "Google Docs is not configured: set GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY and GOOGLE_DOC_ID.",
    );
  }
  const docId = extractDocId(rawDoc);

  const auth = new GoogleAuth({
    credentials: { client_email: email, private_key: rawKey.replace(/\\n/g, "\n") },
    scopes: ["https://www.googleapis.com/auth/documents.readonly"],
  });
  const client = await auth.getClient();
  const url = `https://docs.googleapis.com/v1/documents/${encodeURIComponent(docId)}?includeTabsContent=true`;

  let res: Awaited<ReturnType<typeof client.request<unknown>>>;
  try {
    res = await client.request<unknown>({ url, validateStatus: () => true });
  } catch (err) {
    // Auth failures (bad key etc.): surface the message, never the credentials.
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Google Docs authentication/request failed: ${msg.replace(rawKey, "[redacted]")}. Check GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY.`,
    );
  }

  if (res.status < 200 || res.status >= 300) {
    const hint =
      res.status === 403 || res.status === 404
        ? ` Make sure the Google Docs API is enabled, the doc ID is correct, and share the doc with ${email} as Viewer.`
        : "";
    throw new Error(`Google Docs API returned ${res.status} for doc ${docId}.${hint}`);
  }
  return docJsonToTabs(res.data);
}
