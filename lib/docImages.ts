import { cacheLife } from "next/cache";
import { DOC_IMAGE_FIELDS, docImageUris, fetchDocJson } from "./googleDoc";

/**
 * Download URLs for the doc's embedded images, keyed by `${tabId}/${objectId}`.
 * Google's URLs expire about 30 minutes after they are issued, so this cache
 * never serves a map older than 20 minutes.
 */
export async function getDocImageUris(): Promise<Record<string, string>> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 600, expire: 1200 });
  return docImageUris(await fetchDocJson(DOC_IMAGE_FIELDS));
}
