// Actual Next.js server + browser session + private Storage. Disposable CI only.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { chromium } from "@playwright/test";

export async function exerciseMediaLibraryBrowser({ api, apikey, secret, owner, other, workspace, asset, image, fixture, beginRecovery, finishRecovery }) {
  assert.equal(process.env.GITHUB_ACTIONS,"true");
  assert.equal(process.env.LUMINAR_DISPOSABLE_DB,"yes");
  assert.equal(JSON.parse(readFileSync("supabase/config.jsonc","utf8")).project_id,"luminar-platform-ci");
  assert.equal(api,"http://127.0.0.1:54321");
  assert.ok(secret?.startsWith("sb_secret_") && apikey && !apikey.startsWith("sb_secret_"));
  const uuid = v => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
  assert.ok([workspace,asset,owner.id,other.id,...owner.preservedSessions].every(uuid));
  assert.notEqual(owner.id,other.id);
  const site="http://localhost:3000";
  const pagePath="/affiliate/studio/biblioteca";
  const downloadPath="/api/affiliate/studio/library/"+asset;
  // Use the fixture-owned project only, never inherited hosted Auth or flags.
  assert.ok(!process.env.VERCEL_ENV);
  const env={...process.env,NEXT_PUBLIC_SITE_URL:site,NEXT_PUBLIC_SUPABASE_URL:api,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:apikey,SUPABASE_SECRET_KEY:secret,
    LEGAL_CONSENT_SIGNING_SECRET:randomUUID(),LUMINAR_AUTH_ENABLED:"true",
    LUMINAR_LEGAL_CONSENT_READY:"true",LUMINAR_MEDIA_LIBRARY_LOCAL_TEST:"true",NEXT_TELEMETRY_DISABLED:"1"};
  const next=(...args)=>spawn(process.execPath,["node_modules/next/dist/bin/next",...args],{env,stdio:"ignore"});
  const build=next("build");
  assert.equal((await once(build,"exit"))[0],0,"Media library local Auth build failed");
  const server=next("start","-H","localhost");
  let browser;
  let step="startup";
  const ledger=()=>fixture(`select a.balance_credits||':'||a.reserved_credits||':'||
    (select count(*) from public.workspace_hub_credit_ledger l where l.workspace_id=a.workspace_id)
    from public.workspace_hub_credit_accounts a where workspace_id='${workspace}' and hub_key='affiliate'`);
  let expectedLedger=ledger();
  assert.equal(typeof beginRecovery,"function");
  assert.equal(typeof finishRecovery,"function");
  // The second user is a genuine active member with legal acceptances in the
  // owner's workspace; this still must not authorize a different owner's asset.
  fixture(`begin;
    insert into public.workspace_members(workspace_id,user_id,role,status)
      values ('${workspace}','${other.id}','member','active');
    insert into public.user_legal_acceptances(user_id,document_version_id,action_type,locale)
      select '${other.id}',id,case when document_type='terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,'pt-BR'
      from public.legal_document_versions where status='published' and is_current;
    commit;`);
  try {
    let ready=false;
    for(let i=0;i<60;i++){
      if(server.exitCode!==null) throw Error();
      if(await fetch(site+"/login",{redirect:"error"}).then(r=>r.ok).catch(()=>false)){ready=true;break;}
      await pause(500);
    }
    assert.ok(ready);
    browser=await chromium.launch();
    const context=async()=>{
      const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844}});
      // Keep test UI traffic strictly inside the disposable application.
      await ctx.route("**/*",route=>new URL(route.request().url()).origin===site?route.continue():route.abort());
      return ctx;
    };
    const login=async(ctx,account)=>{
      const page=await ctx.newPage();
      page.setDefaultTimeout(15000);
      await page.goto(site+"/login");
      await page.getByLabel("E-mail",{exact:true}).fill(account.credentials.email);
      await page.getByLabel("Senha",{exact:true}).fill(account.credentials.password);
      await page.locator('form button[type="submit"]:visible').last().click();
      await page.waitForURL(url=>["/onboarding","/affiliate","/affiliate/official","/seller"].includes(url.pathname));
      await ctx.addCookies([{name:"luminar_affiliate_workspace",value:workspace,url:site}]);
      return page;
    };
    const denied=async(ctx,path=downloadPath)=>{
      const response=await ctx.request.get(site+path);
      assert.equal(response.status(),404);
      assert.equal(response.headers()["cache-control"],"private, no-store");
      assert.equal(await response.text(),"Arquivo indisponível.");
    };
    step="anonymous";
    const guest=await context();
    await denied(guest);
    const gp=await guest.newPage();
    await gp.goto(site+pagePath);
    await gp.waitForURL(/\/login/);
    await guest.close();

    step="owner login and Studio navigation";
    const a=await context();
    const page=await login(a,owner);
    await page.goto(site+"/affiliate/studio");
    await page.getByRole("link",{name:"Minha biblioteca"}).click();
    await page.getByRole("link",{name:"Baixar Fone Bluetooth"}).waitFor();
    assert.equal(await page.getByRole("link",{name:/Baixar /}).count(),1);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    step="owner real attachment";
    const response=await a.request.get(site+downloadPath);
    assert.equal(response.status(),200);
    assert.equal(response.headers()["cache-control"],"private, no-store");
    assert.match(response.headers()["content-disposition"],/^attachment;/);
    assert.equal(response.headers()["content-type"],"image/png");
    assert.equal(response.headers()["x-content-type-options"],"nosniff");
    assert.deepEqual(await response.body(),image);
    const pending=page.waitForEvent("download");
    await page.getByRole("link",{name:"Baixar Fone Bluetooth"}).click();
    const download=await pending;
    assert.match(download.suggestedFilename(),/\.png$/);
    assert.deepEqual(readFileSync(await download.path()),image);
    step="owner filters and reload";
    await page.getByRole("link",{name:"Vídeos",exact:true}).click();
    await page.getByRole("heading",{name:"Nenhum arquivo disponível nesta página"}).waitFor();
    assert.equal(await page.getByRole("link",{name:/Baixar /}).count(),0);
    await page.getByRole("link",{name:"Imagens",exact:true}).click();
    await page.getByRole("link",{name:"Baixar Fone Bluetooth"}).waitFor();
    await page.reload();
    await page.getByRole("link",{name:"Baixar Fone Bluetooth"}).waitFor();
    await denied(a,"/api/affiliate/studio/library/"+randomUUID());
    await denied(a,"/api/affiliate/studio/library/not-a-uuid");

    step="owner direct download from official creation history";
    await page.goto(site+"/affiliate/official?tab=estudio");
    const history=page.locator(".studio-history");
    const historyDownload=history.getByRole("link",{name:"Baixar Fone Bluetooth"});
    await historyDownload.waitFor();
    await history.getByText("Créditos cobrados",{exact:true}).waitFor();
    assert.equal(await history.getByRole("link",{name:/Baixar /}).count(),1);
    assert.equal(await historyDownload.getAttribute("href"),downloadPath);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    const historyPending=page.waitForEvent("download");
    await historyDownload.click();
    const historyFile=await historyPending;
    assert.deepEqual(readFileSync(await historyFile.path()),image);

    step="same workspace different account";
    const b=await context();
    const bp=await login(b,other);
    await bp.goto(site+pagePath);
    await bp.getByRole("heading",{name:"Nenhum arquivo disponível nesta página"}).waitFor();
    assert.equal(await bp.getByRole("link",{name:/Baixar /}).count(),0);
    await denied(b);
    await bp.goto(site+"/affiliate/official?tab=estudio");
    await bp.locator(".studio-history").getByText("Nenhuma criação de mídia encontrada.").waitFor();
    assert.equal(await bp.locator(".studio-history").getByRole("link",{name:/Baixar /}).count(),0);
    await denied(b);

    step="live Studio recovery and private account refresh";
    const foreignHistory=bp.locator(".studio-history");
    const refresh=async(view)=>{
      await view.getByRole("button",{name:"Atualizar",exact:true}).click();
      await view.locator("button:enabled").filter({hasText:"Atualizar"}).waitFor();
    };
    const rowFor=(label)=>history.locator(".hist > div").filter({hasText:label});
    const reserved=rowFor("Aguardando processamento");
    await reserved.getByText("Créditos reservados",{exact:true}).waitFor();
    assert.equal(await reserved.getByRole("link").count(),0);
    assert.equal(await rowFor("Cancelada").count(),1);
    assert.equal(ledger(),expectedLedger);
    await beginRecovery();
    assert.equal(ledger(),expectedLedger,"pre-dispatch denial must not settle the reservation");
    await refresh(history);
    const pendingRelease=rowFor("Finalizando liberação");
    await pendingRelease.getByText("Créditos reservados",{exact:true}).waitFor();
    assert.equal(await pendingRelease.getByRole("link").count(),0);
    assert.equal(await reserved.count(),0);
    await refresh(foreignHistory);
    await foreignHistory.getByText("Nenhuma criação de mídia encontrada.").waitFor();
    assert.equal(await foreignHistory.locator(".hist > div").count(),0);
    assert.equal(ledger(),expectedLedger,"history reads must not settle the reservation");
    await finishRecovery();
    // The worker lost the commit ACK but replayed the exact receipt. Only
    // the original reservation is released, never a second debit or job.
    const [balance,held,entries]=expectedLedger.split(":").map(BigInt);
    assert.equal(ledger(),[balance,held-30n,entries+1n].join(":"));
    expectedLedger=ledger();
    await Promise.all([refresh(history),refresh(foreignHistory)]);
    await rowFor("Cancelada").getByText("Créditos liberados",{exact:true}).first().waitFor();
    await history.getByRole("button",{name:"Atualizar",exact:true}).waitFor();
    assert.equal(await rowFor("Cancelada").count(),2);
    assert.equal(await rowFor("Cancelada").getByText("Créditos liberados",{exact:true}).count(),2);
    assert.equal(await pendingRelease.count(),0);
    assert.equal(await history.getByRole("link",{name:/Baixar /}).count(),1);
    await foreignHistory.getByText("Nenhuma criação de mídia encontrada.").waitFor();
    assert.equal(await foreignHistory.locator(".hist > div").count(),0);
    assert.equal(ledger(),expectedLedger,"refresh after recovery must not mutate credits");
    console.log("Studio recovery Chromium: reserved -> release pending -> cancelled; one release, owner-only history, no duplicate debit or provider call.");
    await bp.goto(site+pagePath);
    // The two contexts are independent. A denied request does not affect A.
    assert.equal((await a.request.get(site+downloadPath)).status(),200);
    step="concurrent owner downloads and quota isolation";
    fixture(`update luminar_media_library.download_budget set requests=11,admitted_bytes=${11*image.length},window_started_at=clock_timestamp() where user_id='${owner.id}'`);
    const head=await a.request.head(site+downloadPath);
    assert.equal(head.status(),405);
    const attempts=await Promise.all([a.request.get(site+downloadPath),a.request.get(site+downloadPath)]);
    assert.deepEqual(attempts.map(r=>r.status()).sort(),[200,429]);
    const limited=attempts.find(r=>r.status()===429);
    assert.equal(limited.headers()["retry-after"],"60");
    assert.equal(limited.headers()["cache-control"],"private, no-store");
    assert.deepEqual(await attempts.find(r=>r.status()===200).body(),image);
    assert.equal(fixture(`select requests from luminar_media_library.download_budget where user_id='${owner.id}'`),"12");
    await denied(b);
    await denied(a,"/api/affiliate/studio/library/"+randomUUID());
    assert.equal(fixture(`select count(*) from luminar_media_library.download_budget where user_id='${other.id}'`),"0");
    // Advance only A's test clock via trusted fixture, never a public API.
    fixture(`update luminar_media_library.download_budget set window_started_at=clock_timestamp()-interval '61 seconds' where user_id='${owner.id}'`);
    assert.equal((await a.request.get(site+downloadPath)).status(),200);
    assert.equal(fixture(`select requests from luminar_media_library.download_budget where user_id='${owner.id}'`),"1");
    console.log("Media library HTTP budget: HEAD denied; two concurrent owner downloads yield one 200 and one 429, foreign 404 unchanged, reset allows new download.");
    step="account delivery slots exhausted";
    const occupied=()=>fixture(`select count(*) from luminar_media_delivery.account_slots where user_id='${owner.id}' and (token_a is not null or token_b is not null)`);
    for(let i=0;i<30&&occupied()!=="0";i++)await pause(100);
    assert.equal(occupied(),"0","completed HTTP bodies release application slots");
    const seedA=randomUUID(),seedB=randomUUID();
    fixture(`begin; set local role service_role; set local "request.jwt.claims"='{"role":"service_role"}';
      select public.acquire_shopee_media_delivery_slot('${owner.id}','${seedA}');
      select public.acquire_shopee_media_delivery_slot('${owner.id}','${seedB}'); commit;`);
    const busy=await a.request.get(site+downloadPath);
    assert.equal(busy.status(),429);
    assert.equal(busy.headers()["retry-after"],"5");
    assert.equal(busy.headers()["cache-control"],"private, no-store");
    assert.equal(fixture(`select requests from luminar_media_library.download_budget where user_id='${owner.id}'`),"1","busy must not consume technical budget");
    await denied(b);
    fixture(`begin; set local role service_role; set local "request.jwt.claims"='{"role":"service_role"}';
      select public.release_shopee_media_delivery_slot('${owner.id}','${seedA}'); commit;`);
    assert.equal((await a.request.get(site+downloadPath)).status(),200);
    fixture(`begin; set local role service_role; set local "request.jwt.claims"='{"role":"service_role"}';
      select public.release_shopee_media_delivery_slot('${owner.id}','${seedB}'); commit;`);
    for(let i=0;i<30&&occupied()!=="0";i++)await pause(100);
    assert.equal(occupied(),"0");
    console.log("Media library HTTP slots: busy 429 before byte budget, foreign 404 preserved, exact release restores delivery, drained HTTP releases slot.");
    step="workspace spoof and membership revocation";
    await b.addCookies([{name:"luminar_affiliate_workspace",value:randomUUID(),url:site}]);
    await denied(b);
    await b.addCookies([{name:"luminar_affiliate_workspace",value:workspace,url:site}]);
    fixture(`delete from public.workspace_members where workspace_id='${workspace}' and user_id='${other.id}'`);
    await denied(b);
    await bp.reload();
    await bp.getByRole("heading",{name:"Acesso indisponível"}).waitFor();
    step="owner session revoked";
    // Preserve the two earlier fixture sessions used by the concurrency suite.
    const browserSessions=fixture(`select count(*) from auth.sessions where user_id='${owner.id}' and id not in (${owner.preservedSessions.map(id=>"'"+id+"'").join(",")})`);
    assert.equal(browserSessions,"1");
    fixture(`delete from auth.sessions where user_id='${owner.id}' and id not in (${owner.preservedSessions.map(id=>"'"+id+"'").join(",")})`);
    await denied(a);
    assert.equal(ledger(),expectedLedger,"library reads must not change wallet or ledger");
    console.log("Media library Chromium passed: owner login, byte-identical attachment, filters/reload, anonymous, same-workspace account, spoof, revoked membership and revoked session; zero credit mutation.");
  } catch {
    // Do not log credentials, tokens, cookies, HTML or private file paths.
    throw new Error("Local media library Chromium failed at "+step);
  } finally {
    await browser?.close();
    server.kill();
    fixture(`delete from public.workspace_members where workspace_id='${workspace}' and user_id='${other.id}'`);
  }
}
