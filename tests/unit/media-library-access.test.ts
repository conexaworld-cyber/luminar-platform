import { afterEach, describe, expect, it, vi } from "vitest";
import { isMediaLibraryLocalEnabled } from "@/lib/supabase/config";
import { readStudioCreationHistory } from "@/app/actions/studio-creation-history";
import { resolveMediaLibrary } from "@/lib/affiliate/media-library-access";
import { MediaDeliveryBusyError, MediaDownloadLimitError } from "@/lib/affiliate/media-library-errors";
import { GET, HEAD } from "@/app/api/affiliate/studio/library/[assetId]/route";

const id="ca500000-0000-4000-8000-000000000001";
const workspace="ca200000-0000-4000-8000-000000000001";
const actor="f1000000-0000-4000-8000-000000000001";
const mocks=vi.hoisted(()=>({client:vi.fn(),cookie:vi.fn(),library:vi.fn(),download:vi.fn()}));
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:mocks.client}));
vi.mock("next/headers",()=>({cookies:async()=>({get:mocks.cookie})}));
vi.mock("@/lib/affiliate/media-private-storage",()=>({createPrivateMediaLibrary:mocks.library}));
function enable(){
  for(const [k,v] of Object.entries({GITHUB_ACTIONS:"true",LUMINAR_DISPOSABLE_DB:"yes",LUMINAR_MEDIA_LIBRARY_LOCAL_TEST:"true",
    NEXT_PUBLIC_SUPABASE_URL:"http://127.0.0.1:54321",NEXT_PUBLIC_SITE_URL:"http://localhost:3000",
    LUMINAR_AUTH_ENABLED:"true",LUMINAR_LEGAL_CONSENT_READY:"true",LEGAL_CONSENT_SIGNING_SECRET:"x".repeat(32),
    SUPABASE_SECRET_KEY:"sb_secret_fake",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_fake"})) vi.stubEnv(k,v);
  vi.stubEnv("VERCEL_ENV","");
}
function client(options:{foreign?:boolean;unconfirmed?:boolean;role?:string;denied?:boolean}={}){
  const getUser=vi.fn(async()=>({data:{user:{id:options.foreign?id:actor,email_confirmed_at:options.unconfirmed?null:"confirmed"}},error:null}));
  const eq=vi.fn().mockReturnThis();
  eq.mockReturnValueOnce({eq:async()=>({data:options.denied?[]:[{workspace_id:workspace,role:options.role??"owner"}],error:null})});
  mocks.client.mockResolvedValue({auth:{getSession:async()=>({data:{session:{access_token:"synthetic-token",user:{id:actor}}},error:null}),getUser},
    from:()=>({select:()=>({eq})})});
  mocks.library.mockReturnValue({download:mocks.download});
  return getUser;
}
const req=new Request("http://localhost:3000/api/affiliate/studio/library/"+id);
const context={params:Promise.resolve({assetId:id})};
afterEach(()=>{vi.unstubAllEnvs();vi.resetAllMocks();});
describe("private library route gate",()=>{
  it("never opens in hosted environments, even with the local flag",async()=>{
    enable();expect(isMediaLibraryLocalEnabled()).toBe(true);
    for(const key of ["preview","production"]){
      vi.stubEnv("VERCEL_ENV",key);
      expect(isMediaLibraryLocalEnabled()).toBe(false);
      expect((await GET(req,context)).status).toBe(404);
      expect(await readStudioCreationHistory()).toEqual({status:"closed"});
    }
    expect(mocks.client).not.toHaveBeenCalled();
  });
  it("rejects malformed IDs before auth and rejects non-local URL",async()=>{
    enable();
    expect((await GET(req,{params:Promise.resolve({assetId:"../private"})})).status).toBe(404);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL","https://example.invalid");
    expect((await GET(req,context)).status).toBe(404);
    expect(mocks.client).not.toHaveBeenCalled();
  });
  it.each([{foreign:true},{unconfirmed:true},{role:"analyst"},{denied:true}])("denies invalid account or membership %j",async options=>{
    enable();client(options);
    expect((await resolveMediaLibrary()).status).toBe("denied");
    expect(mocks.library).not.toHaveBeenCalled();
  });
  it("does not trust the workspace cookie",async()=>{
    enable();client();mocks.cookie.mockReturnValue({value:id});
    expect((await GET(req,context)).status).toBe(404);
    expect(mocks.library).not.toHaveBeenCalled();
  });
  it("passes verified JWT and selected workspace to server-only adapter",async()=>{
    enable();const getUser=client();
    mocks.download.mockResolvedValue(new Response("fixture",{headers:{"Cache-Control":"private, no-store","Content-Disposition":"attachment"}}));
    const r=await GET(req,context);
    expect(r.status).toBe(200);
    expect(getUser).toHaveBeenCalledWith("synthetic-token");
    expect(mocks.library).toHaveBeenCalledWith(expect.objectContaining({accessToken:"synthetic-token",serviceCredential:"sb_secret_fake"}));
    expect(mocks.download).toHaveBeenCalledWith(workspace,id);
    expect(r.headers.get("referrer-policy")).toBe("no-referrer");
  });
  it("returns a private rate limit response only for authorized owned asset admission",async()=>{
    enable();client();mocks.download.mockRejectedValue(new MediaDownloadLimitError());
    const r=await GET(req,context);
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBe("60");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
  });
  it("returns a distinct account busy response",async()=>{
    enable();client();mocks.download.mockRejectedValue(new MediaDeliveryBusyError());
    const r=await GET(req,context);
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBe("5");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
  });
  it("HEAD never reads the asset or consumes allowance",()=>{
    expect(HEAD().status).toBe(405);
    expect(mocks.client).not.toHaveBeenCalled();
  });
  it("returns identical no-store denial on foreign asset or storage failure",async()=>{
    enable();client();mocks.download.mockRejectedValue(new Error("private path"));
    const r=await GET(req,context);
    expect(r.status).toBe(404);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(await r.text()).toBe("Arquivo indisponível.");
  });
});
