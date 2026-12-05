import { getDocImageUris } from "@/lib/docImages";
import { DRIVE_IMAGE_SIZE, DRIVE_THUMB_SIZE, fetchDriveImage, googleConfigured } from "@/lib/googleDoc";

/**
 * Serves an entry's image from the private doc, behind the password gate (proxy.ts).
 *   /media/doc/<tabId>/<objectId>  image embedded in the doc
 *   /media/drive/<fileId>          image linked from Google Drive
 *   /media/mock/<seed>             placeholder for mock data
 * An image never changes under the same ID, so browsers may keep it for a day.
 */
const CACHE = "private, max-age=86400, immutable";

const notFound = () => new Response("Image not found", { status: 404, headers: { "Cache-Control": "private, max-age=60" } });

export async function GET(req: Request, ctx: RouteContext<"/media/[...ref]">) {
  const [kind, ...rest] = (await ctx.params).ref;

  if (kind === "mock" && rest.length === 1) return mockImage(rest[0]);
  if (!googleConfigured()) return notFound();

  if (kind === "doc" && rest.length === 2) {
    const uri = (await getDocImageUris())[`${rest[0]}/${rest[1]}`];
    if (!uri) return notFound();
    const res = await fetch(uri);
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/")) return notFound();
    return new Response(res.body, { headers: { "Content-Type": type, "Cache-Control": CACHE } });
  }

  if (kind === "drive" && rest.length === 1) {
    const size = new URL(req.url).searchParams.get("size") === "thumb" ? DRIVE_THUMB_SIZE : DRIVE_IMAGE_SIZE;
    const img = await fetchDriveImage(rest[0], size);
    if (!img) return notFound();
    return new Response(img.bytes, { headers: { "Content-Type": img.type, "Cache-Control": CACHE } });
  }

  return notFound();
}

/** A deterministic gradient "photo" so mock entries have something to show. */
function mockImage(seed: string): Response {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const a = h % 360;
  const b = (a + 50 + (h % 80)) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${a} 70% 62%)"/><stop offset="1" stop-color="hsl(${b} 65% 42%)"/></linearGradient></defs>
<rect width="800" height="600" fill="url(#g)"/>
<path d="M0 470 L210 300 L360 420 L520 250 L800 480 V600 H0Z" fill="rgb(0 0 0 / 0.22)"/>
<circle cx="620" cy="150" r="60" fill="rgb(255 255 255 / 0.55)"/>
</svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": CACHE } });
}
