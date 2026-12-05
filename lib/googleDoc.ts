import { GoogleAuth } from "google-auth-library";
import { driveFileId, driveIdsInText, isNonImageFilename, stripDriveUrls, stripImageFilenames } from "./mediaRef";
import type { DocBlock, DocTab, MediaRef } from "./types";

/* Narrow views of the Docs API `documents.get` response (only what we read). */
interface TextRun {
  content?: string;
  textStyle?: { link?: { url?: string } };
}
interface ParagraphElement {
  textRun?: TextRun;
  person?: { personProperties?: { name?: string; email?: string } };
  richLink?: { richLinkProperties?: { title?: string; uri?: string } };
  dateElement?: { dateElementProperties?: { displayText?: string } };
  inlineObjectElement?: { inlineObjectId?: string };
}
interface StructuralElement {
  paragraph?: { elements?: ParagraphElement[]; positionedObjectIds?: string[] };
  table?: { tableRows?: { tableCells?: { content?: StructuralElement[] }[] }[] };
  sectionBreak?: unknown;
  tableOfContents?: unknown;
}
interface Body {
  content?: StructuralElement[];
}
interface EmbeddedObject {
  imageProperties?: { contentUri?: string };
}
type ObjectMap<K extends string> = Record<string, { [P in K]?: { embeddedObject?: EmbeddedObject } }>;
interface DocumentTab {
  body?: Body;
  inlineObjects?: ObjectMap<"inlineObjectProperties">;
  positionedObjects?: ObjectMap<"positionedObjectProperties">;
}
interface ApiTab {
  tabProperties?: { title?: string; tabId?: string };
  documentTab?: DocumentTab;
  childTabs?: ApiTab[];
}
interface ApiDocument extends DocumentTab {
  title?: string;
  tabs?: ApiTab[];
}

/** Tab ID used for docs without tabs (the legacy single-body shape). */
export const LEGACY_TAB_ID = "_";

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

/** Drive file ID when this element is a link to a Drive image (hyperlink or file chip), else null. */
function driveImageLink(el: ParagraphElement): string | null {
  if (el.richLink) {
    const { uri, title } = el.richLink.richLinkProperties ?? {};
    return uri && !isNonImageFilename(title ?? "") ? driveFileId(uri) : null;
  }
  const url = el.textRun?.textStyle?.link?.url;
  return url ? driveFileId(url) : null;
}

/**
 * Text and images of a paragraph inside a table cell. Images are embedded or
 * positioned images plus Drive links (hyperlinks, file chips or plain URLs);
 * their link text, chip titles and image filenames are left out of the text.
 */
function readParagraph(p: NonNullable<StructuralElement["paragraph"]>, tabId: string): { text: string; media: MediaRef[] } {
  const media: MediaRef[] = [
    ...(p.elements ?? []).flatMap((el) => el.inlineObjectElement?.inlineObjectId ?? []),
    ...(p.positionedObjectIds ?? []),
  ].map((objectId) => ({ kind: "doc", tabId, objectId }));

  const driveIds = new Set<string>();
  let text = "";
  for (const el of p.elements ?? []) {
    const linked = driveImageLink(el);
    if (linked) {
      driveIds.add(linked);
      continue;
    }
    const t = elementText(el);
    if (el.textRun) driveIdsInText(t).forEach((id) => driveIds.add(id));
    text += t;
  }
  for (const fileId of driveIds) media.push({ kind: "drive", fileId });

  text = stripImageFilenames(stripDriveUrls(text.replace(/\n$/, "")))
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  return { text, media };
}

/** Text of a table cell (paragraphs and nested table text joined with "\n", trimmed) and its images. */
function readCell(content: StructuralElement[] | undefined, tabId: string): { text: string; media: MediaRef[] } {
  const parts: string[] = [];
  const media: MediaRef[] = [];
  for (const el of content ?? []) {
    if (el.paragraph) {
      const para = readParagraph(el.paragraph, tabId);
      parts.push(para.text);
      media.push(...para.media);
    } else if (el.table) {
      for (const row of el.table.tableRows ?? []) {
        for (const cell of row.tableCells ?? []) {
          const inner = readCell(cell.content, tabId);
          if (inner.text) parts.push(inner.text);
          media.push(...inner.media);
        }
      }
    }
  }
  return { text: parts.join("\n").trim(), media };
}

function bodyToBlocks(body: Body | undefined, tabId: string): DocBlock[] {
  const blocks: DocBlock[] = [];
  for (const el of body?.content ?? []) {
    if (el.paragraph) {
      blocks.push({ type: "paragraph", text: paragraphText(el.paragraph.elements) });
    } else if (el.table) {
      const cells = (el.table.tableRows ?? []).map((row) =>
        (row.tableCells ?? []).map((cell) => readCell(cell.content, tabId)),
      );
      const block: DocBlock = { type: "table", rows: cells.map((r) => r.map((c) => c.text)) };
      if (cells.some((r) => r.some((c) => c.media.length))) block.media = cells.map((r) => r.map((c) => c.media));
      blocks.push(block);
    }
    // sectionBreak, tableOfContents and unknown elements are skipped.
  }
  return blocks;
}

function walkTabs(tabs: ApiTab[], visit: (tab: ApiTab) => void): void {
  for (const tab of tabs) {
    visit(tab);
    walkTabs(tab.childTabs ?? [], visit);
  }
}

const asDoc = (doc: unknown) => (doc && typeof doc === "object" ? doc : {}) as ApiDocument;

/** Convert a `documents.get?includeTabsContent=true` response into DocTab[]. */
export function docJsonToTabs(doc: unknown): DocTab[] {
  const d = asDoc(doc);
  if (Array.isArray(d.tabs)) {
    const out: DocTab[] = [];
    walkTabs(d.tabs, (tab) =>
      out.push({
        title: tab.tabProperties?.title ?? "",
        blocks: bodyToBlocks(tab.documentTab?.body, tab.tabProperties?.tabId ?? ""),
      }),
    );
    return out;
  }
  return [{ title: d.title ?? "", blocks: bodyToBlocks(d.body, LEGACY_TAB_ID) }];
}

/** Short-lived download URLs of every embedded image, keyed by `${tabId}/${objectId}`. */
export function docImageUris(doc: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const add = (tabId: string, t: DocumentTab | undefined) => {
    for (const [id, o] of Object.entries(t?.inlineObjects ?? {})) {
      const uri = o.inlineObjectProperties?.embeddedObject?.imageProperties?.contentUri;
      if (uri) out[`${tabId}/${id}`] = uri;
    }
    for (const [id, o] of Object.entries(t?.positionedObjects ?? {})) {
      const uri = o.positionedObjectProperties?.embeddedObject?.imageProperties?.contentUri;
      if (uri) out[`${tabId}/${id}`] = uri;
    }
  };
  const d = asDoc(doc);
  if (Array.isArray(d.tabs)) walkTabs(d.tabs, (tab) => add(tab.tabProperties?.tabId ?? "", tab.documentTab));
  else add(LEGACY_TAB_ID, d);
  return out;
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

function credentials() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const rawKey = process.env.GOOGLE_PRIVATE_KEY;
  const rawDoc = process.env.GOOGLE_DOC_ID;
  if (!email || !rawKey || !rawDoc) {
    throw new Error(
      "Google Docs is not configured: set GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY and GOOGLE_DOC_ID.",
    );
  }
  return { email, rawKey, docId: extractDocId(rawDoc) };
}

let cachedAuth: { key: string; auth: GoogleAuth } | null = null;

function getGoogleAuth(email: string, rawKey: string): GoogleAuth {
  const key = `${email}\0${rawKey}`;
  if (cachedAuth?.key === key) return cachedAuth.auth;
  const auth = new GoogleAuth({
    credentials: { client_email: email, private_key: rawKey.replace(/\\n/g, "\n") },
    scopes: [
      "https://www.googleapis.com/auth/documents.readonly",
      "https://www.googleapis.com/auth/drive.readonly",
    ],
  });
  cachedAuth = { key, auth };
  return auth;
}

/** Authenticated request as the service account (read-only Docs + Drive). Never leaks the key. */
async function googleRequest<T>(url: string, opts: { responseType?: "arraybuffer" } = {}) {
  const { email, rawKey } = credentials();
  const auth = getGoogleAuth(email, rawKey);
  try {
    const client = await auth.getClient();
    return await client.request<T>({ url, validateStatus: () => true, ...opts });
  } catch (err) {
    // Auth failures (bad key etc.): surface the message, never the credentials.
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Google authentication/request failed: ${msg.replace(rawKey, "[redacted]")}. Check GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY.`,
    );
  }
}

/** Field masks so `documents.get` skips styles, headers, footers, and unused metadata. */
const PARA_FIELDS =
  "paragraph(elements(textRun(content,textStyle/link/url),person/personProperties(name,email),richLink/richLinkProperties(title,uri),dateElement/dateElementProperties/displayText,inlineObjectElement/inlineObjectId),positionedObjectIds)";
const CELL_FIELDS = `${PARA_FIELDS},table/tableRows/tableCells/content(${PARA_FIELDS})`;
const BODY_FIELDS = `body/content(${PARA_FIELDS},table/tableRows/tableCells/content(${CELL_FIELDS}))`;
const IMAGE_FIELDS = "inlineObjects,positionedObjects";

function tabFields(docTabFields: string, depth = 2): string {
  const inner = `tabProperties(tabId,title),documentTab(${docTabFields})`;
  return depth > 0 ? `${inner},childTabs(${tabFields(docTabFields, depth - 1)})` : inner;
}

// With includeTabsContent=true, Google rejects legacy top-level body/object fields in the mask.
export const DOC_CONTENT_FIELDS = `title,tabs(${tabFields(BODY_FIELDS)})`;
export const DOC_IMAGE_FIELDS = `tabs(${tabFields(IMAGE_FIELDS)})`;

/** The raw `documents.get` response for the configured doc, with every tab's content. */
export async function fetchDocJson(fields?: string): Promise<unknown> {
  const { email, docId } = credentials();
  const params = new URLSearchParams({ includeTabsContent: "true" });
  if (fields) params.set("fields", fields);
  const url = `https://docs.googleapis.com/v1/documents/${encodeURIComponent(docId)}?${params}`;
  const res = await googleRequest<unknown>(url);
  if (res.status < 200 || res.status >= 300) {
    const detail = (res.data as { error?: { message?: string } } | undefined)?.error?.message;
    const hint =
      res.status === 403 || res.status === 404
        ? ` Make sure the Google Docs API is enabled, the doc ID is correct, and share the doc with ${email} as Viewer.`
        : "";
    throw new Error(`Google Docs API returned ${res.status} for doc ${docId}${detail ? `: ${detail}` : ""}.${hint}`);
  }
  return res.data;
}

export async function fetchDocTabs(): Promise<DocTab[]> {
  return docJsonToTabs(await fetchDocJson(DOC_CONTENT_FIELDS));
}

/** Longest side, in pixels, of full-size Drive images we serve (big enough for the full-screen viewer). */
export const DRIVE_IMAGE_SIZE = 1600;
/** Longest side, in pixels, for grid/card thumbnails. */
export const DRIVE_THUMB_SIZE = 600;
/** Vercel functions can't send a response over 4.5 MB; stay under it with some margin. */
const MAX_RESPONSE_BYTES = 4_000_000;

/**
 * A Drive image, resized by Google to `size` px (as JPEG, so HEIC works too),
 * fetched as the service account. Falls back to the original file when Drive has no
 * thumbnail yet, if the original fits in a response. The file must be shared with the
 * service account (or be viewable by anyone with the link), and the Drive API must
 * be enabled. Returns null when it is missing, not shared, not an image, or too big.
 */
export async function fetchDriveImage(fileId: string, size = DRIVE_IMAGE_SIZE): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  const base = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;
  const meta = await googleRequest<{ mimeType?: string; size?: string; thumbnailLink?: string }>(
    `${base}?fields=mimeType,size,thumbnailLink&supportsAllDrives=true`,
  );
  if (meta.status !== 200) {
    const hint =
      meta.status === 403 || meta.status === 404
        ? ` Enable the Google Drive API and share the file with ${credentials().email} (or "anyone with the link").`
        : "";
    console.warn(`Drive file ${fileId}: HTTP ${meta.status}.${hint}`);
    return null;
  }
  const { mimeType = "", size: fileSize, thumbnailLink } = meta.data;
  if (!mimeType.startsWith("image/")) return null;

  if (thumbnailLink) {
    // A signed, short-lived URL. Fetch it without the service account's auth header
    // (requests to it with that header hang).
    const res = await fetch(thumbnailLink.replace(/=s\d+$/, `=s${size}`), {
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    const type = res?.headers.get("content-type") ?? "";
    if (res?.ok && type.startsWith("image/")) return { bytes: await res.arrayBuffer(), type };
    console.warn(`Drive file ${fileId}: resized image unavailable (HTTP ${res?.status ?? "error"}), trying the original.`);
  }

  if (Number(fileSize) > MAX_RESPONSE_BYTES) {
    console.warn(`Drive file ${fileId}: original is ${(Number(fileSize) / 1e6).toFixed(1)} MB, too big to serve.`);
    return null;
  }
  const res = await googleRequest<ArrayBuffer>(`${base}?alt=media&supportsAllDrives=true`, { responseType: "arraybuffer" });
  const type = res.headers.get("content-type") ?? "";
  if (res.status !== 200 || !type.startsWith("image/")) return null;
  return { bytes: res.data, type };
}
