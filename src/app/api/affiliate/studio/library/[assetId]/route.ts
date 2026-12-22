import { resolveMediaLibrary } from "@/lib/affiliate/media-library-access";
import { MediaDeliveryBusyError, MediaDownloadLimitError } from "@/lib/affiliate/media-library-errors";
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
  } catch (error) {
    if (error instanceof MediaDeliveryBusyError) return new Response("Há downloads em andamento nesta conta. Tente novamente em instantes.", {
      status: 429, headers: {"Retry-After":"5","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
        "Content-Type":"text/plain; charset=utf-8","Referrer-Policy":"no-referrer"}
    });
    if (error instanceof MediaDownloadLimitError) return new Response("Limite temporário de downloads. Tente novamente em até um minuto.", {
      status: 429, headers: {"Retry-After":"60","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
        "Content-Type":"text/plain; charset=utf-8","Referrer-Policy":"no-referrer"}
    });
    return unavailable();
  }
}

// Next otherwise synthesizes HEAD from GET, which would reserve allowance
// and read an entire private object unnecessarily.
export function HEAD() {
  return new Response(null, {status:405,headers:{"Allow":"GET","Cache-Control":"private, no-store"}});
}
