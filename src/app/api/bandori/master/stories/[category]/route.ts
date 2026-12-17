import { NO_STORE_HTTP_CACHE_POLICY, SNAPSHOT_HTTP_CACHE_POLICY, withHttpCachePolicy } from "@/lib/api-cache";
import { jsonError, jsonRouteError, jsonSuccess } from "@/lib/api-response";
import { rejectUnsupportedBandoriMasterQuery } from "@/lib/bandori-master-api";
import { isStoryCategory } from "@/lib/bandori/stories/api-contract";
import { readBandoriStories } from "@/lib/bandori/stories/api-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ category: string }> }) {
  const { category } = await context.params;
  if (!isStoryCategory(category)) {
    return jsonError(404, "BANDORI_STORY_CATEGORY_NOT_FOUND", "Unknown Bandori story category", {
      headers: withHttpCachePolicy(NO_STORE_HTTP_CACHE_POLICY),
    });
  }
  const rejected = rejectUnsupportedBandoriMasterQuery(request);
  if (rejected) return rejected;
  try {
    return jsonSuccess(await readBandoriStories(category), {
      headers: withHttpCachePolicy(SNAPSHOT_HTTP_CACHE_POLICY),
    });
  } catch (error) {
    console.error("Bandori story data API error", error);
    return jsonRouteError(error, {
      status: 500, code: "BANDORI_STORY_DATA_READ_FAILED", message: "Failed to fetch Bandori story data",
    }, { headers: withHttpCachePolicy(NO_STORE_HTTP_CACHE_POLICY) });
  }
}
