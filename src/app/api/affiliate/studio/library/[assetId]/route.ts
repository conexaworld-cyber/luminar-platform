import { resolveMediaLibrary } from "@/lib/affiliate/media-library-access";
import { libraryAssetId } from "@/lib/affiliate/media-library-page";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function unavailable() {
  // Do not reveal whether a foreign ID exists, or why authorization failed.
  return new Response("Arquivo indisponível.", { status: 404, headers: {
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    "Content-Type": "text/plain; charset=utf-8", "Referrer-Policy": "no-referrer"
  } });
}
export async function GET(_request: Request, { params }: { params: Promise<{ assetId: string }> }) {
  const asset = libraryAssetId.safeParse((await params).assetId);
  if (!asset.success) return unavailable();
  const access = await resolveMediaLibrary();
  if (access.status !== "ready") return unavailable();
  try {
    const response = await access.library.download(access.workspaceId, asset.data);
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch { return unavailable(); }
}
