import type { MediaRef } from "./types";

/** Same-origin URL that serves the image (see app/media/[...ref]/route.ts). */
export function mediaUrl(ref: MediaRef, opts?: { thumb?: boolean }): string {
  const enc = encodeURIComponent;
  switch (ref.kind) {
    case "doc":
      return `/media/doc/${enc(ref.tabId)}/${enc(ref.objectId)}`;
    case "drive":
      return `/media/drive/${enc(ref.fileId)}${opts?.thumb ? "?size=thumb" : ""}`;
    case "mock":
      return `/media/mock/${enc(ref.seed)}`;
  }
}

/** Drive file ID from a Drive/Docs share link, or null for any other URL. */
export function driveFileId(url: string): string | null {
  const m =
    url.match(/(?:drive|docs)\.google\.com\/(?:a\/[^/]+\/)?file\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{10,})/) ??
    url.match(/(?:drive|docs)\.google\.com\/(?:open|uc|thumbnail)\?(?:[^#]*&)?id=([A-Za-z0-9_-]{10,})/) ??
    url.match(/drive\.usercontent\.google\.com\/(?:download|u\/\d+\/uc)\?(?:[^#]*&)?id=([A-Za-z0-9_-]{10,})/);
  return m ? m[1] : null;
}

const URL_IN_TEXT = /https?:\/\/[^\s<>"')\]]+/g;

/** Drive file IDs of every Drive link written as plain text. */
export function driveIdsInText(text: string): string[] {
  return (text.match(URL_IN_TEXT) ?? []).flatMap((u) => driveFileId(u) ?? []);
}

/** Text with plain-text Drive links removed. */
export const stripDriveUrls = (text: string) => text.replace(URL_IN_TEXT, (u) => (driveFileId(u) ? "" : u));

/** A filename with a non-image extension (a Drive chip for a PDF, doc, etc.), which is not treated as an image. */
export const isNonImageFilename = (name: string) => /\.(pdf|docx?|xlsx?|pptx?|csv|txt|zip|mp3|m4a|wav)$/i.test(name.trim());

/** Text with image filenames ("IMG_1234.jpg", "4003e4fa-….jpg") removed. */
export const stripImageFilenames = (text: string) =>
  text.replace(/[\w\-.()]+\.(jpe?g|png|gif|webp|heic|heif|avif|tiff?|bmp)\b/gi, "");
