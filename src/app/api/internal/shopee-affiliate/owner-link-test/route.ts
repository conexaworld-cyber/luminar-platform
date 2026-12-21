// TEMPORARY operator-only diagnostic. Remove after a single test.
// Never expose this as the normal individual-link action or use shared
// discovery credentials on behalf of another affiliate.
import { createHash, timingSafeEqual } from "node:crypto";
import { canPreviewGarimpo } from "@/lib/affiliate/garimpo-preview";
import { generateShopeeAffiliateShortLink, ShopeeAffiliateApiError } from "@/lib/shopee-affiliate-api";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const expires=Date.parse("2026-12-21T10:53:12.534Z");
const tokenDigest="801e19d190bd703508e5a59c552b3c9238d7b1e138f52864b51c2834705fc004";
const digest=(value:string)=>createHash("sha256").update(value,"utf8").digest("hex");
const matches=(a:string,b:string)=>/^[a-f0-9]{64}$/.test(a) && /^[a-f0-9]{64}$/.test(b) &&
  timingSafeEqual(Buffer.from(a,"hex"),Buffer.from(b,"hex"));
const eligible=async()=>Date.now()<expires && await canPreviewGarimpo();
const headers={"Cache-Control":"no-store, private","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff",
  "X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
function response(body:Record<string,unknown>,status:number){
  return new Response(JSON.stringify(body),{status,headers:{...headers,"Content-Type":"application/json; charset=utf-8"}});
}
export async function GET(){
  if(!(await eligible()))return response({status:"not_found"},404);
  return new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Diagnóstico Shopee titular</title><h1>Diagnóstico restrito de link</h1><p>Um pedido para o produto previamente autorizado; não habilita o Garimpo.</p><form method="post"><label>Token temporário <input name="token" type="password" required autocomplete="off" maxlength="64"></label><p><label>Impressão digital da conta <input name="fingerprint" type="password" required autocomplete="off" maxlength="64"></label></p><button type="submit">Gerar link de teste</button></form></html>',{status:200,headers:{...headers,"Content-Type":"text/html; charset=utf-8"}});
}
let attempted=false;
export async function POST(request:Request){
  if(!(await eligible()))return response({status:"not_found"},404);
  if(request.headers.get("origin")!==new URL(request.url).origin ||
    request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded")
    return response({status:"forbidden"},403);
  const length=Number(request.headers.get("content-length")??0);
  if(length>512 || !request.body)return response({status:"invalid_request"},400);
  const reader=request.body.getReader();
  const buffer=new Uint8Array(512);let offset=0;
  try {
    for(;;){const {done,value}=await reader.read();if(done)break;
      if(offset+value.length>buffer.length)return response({status:"invalid_request"},400);
      buffer.set(value,offset);offset+=value.length;
    }
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  const params=new URLSearchParams(new TextDecoder().decode(buffer.subarray(0,offset)));
  const token=params.get("token")??"", fingerprint=params.get("fingerprint")??"";
  if(params.size!==2 || !/^[a-f0-9]{64}$/.test(token) || !matches(digest(token),tokenDigest))
    return response({status:"forbidden"},403);
  const appId=process.env.SHOPEE_AFFILIATE_APP_ID?.trim()??"";
  const secret=process.env.SHOPEE_AFFILIATE_APP_SECRET?.trim()??"";
  if(!appId || !secret || !matches(digest(appId),fingerprint))
    return response({status:"owner_mismatch"},409);
  // Best-effort same-instance protection; operator submits exactly once,
  // no network retries; token is short-lived and required on all instances.
  if(attempted)return response({status:"already_attempted"},409);
  attempted=true;
  try{
    const result=await generateShopeeAffiliateShortLink({shopId:"467902992",itemId:"57865025245"},{appId,secret});
    return response({status:"success",ownerAppMatches:true,shortLink:result.generateShortLink.shortLink},200);
  }catch(error){
    const stage=error instanceof ShopeeAffiliateApiError?error.stage:"unknown";
    const code=error instanceof ShopeeAffiliateApiError&&/^\d{3,6}$/.test(String(error.code))?String(error.code):null;
    return response({status:"provider_error",ownerAppMatches:true,stage,code},502);
  }
}
