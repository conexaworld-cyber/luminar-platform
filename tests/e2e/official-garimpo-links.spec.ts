import { expect,test,type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css=readFileSync(resolve(process.cwd(),"src/components/official/painel.css"),"utf8");
let bundle:string;
test.beforeAll(async()=>{
  // Bundle the actual React component, replacing ONLY its two server actions.
  // No provider, credentials, auth bypass or hosted fixture route.
  const compiled=await build({
    stdin:{contents:`
      import React from "react";
      import {createRoot} from "react-dom/client";
      import {OfficialProducts} from "./src/components/official/official-products";
      const state=window.__linksFixture={calls:[],copies:[],allowClipboard:false,hold:false};
      Object.defineProperty(navigator,"clipboard",{configurable:true,value:{
        writeText:async text=>{if(!state.allowClipboard) throw new Error("denied");state.copies.push(text);}
      }});
      const root=createRoot(document.getElementById("fixture"));
      state.active=true;state.released=true;state.enabled=window.__linksEnabled;
      const render=()=>root.render(<OfficialProducts released={state.released} active={state.active} linksEnabled={state.enabled}/>);
      state.setActive=active=>{state.active=active;render();};
      state.setPermissions=(released,enabled)=>{state.released=released;state.enabled=enabled;render();};
      state.setActive(true);
    `,resolveDir:process.cwd(),loader:"tsx"},
    bundle:true,write:false,platform:"browser",jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},
    plugins:[{name:"disposable-actions",setup(build){
      build.onResolve({filter:/^@\/app\/actions\/shopee-garimpo(-links)?$/},args=>({path:args.path,namespace:"fixture"}));
      build.onLoad({filter:/.*/,namespace:"fixture"},args=>{
        if(args.path.endsWith("-links")) return {loader:"js",contents:`
          export async function generateGarimpoAffiliateLinks(request) {
            const state=window.__linksFixture;state.calls.push(request);
            if(state.hold) await new Promise(resolve=>{state.release=resolve;});
            const items=request.products.map((product,i)=> i===1 ?
              {...product,status:"error",message:"Falha do item"} :
              {...product,status:"success",url:"https://s.shopee.com.br/fixture-"+product.itemId});
            return {status:"success",items,total:items.length,successCount:items.filter(x=>x.status==="success").length,history:"saved"};
          }`};
        return {loader:"js",contents:`
          export async function searchShopeeGarimpo() {
            const products=["456","457"].map(id=>({normalizedOffer:{
              marketplaceId:"shopee",shop:{externalId:"123"},product:{externalId:id,title:"Produto sintético "+id,imageUrl:null},
              pricing:{min:{value:10},max:{value:10},currencyCode:"BRL"},commission:{rate:{value:10},perSale:{value:1},currencyCode:"BRL"},
              source:{channel:"official_api"},fetchedAt:"2026-12-27T12:00:00Z"
            }}));
            return {status:"success",products,page:1,pageSize:50,hasNextPage:false};
          }`};
      });
    }}]
  });
  bundle=compiled.outputFiles[0].text;
});

async function mount(page:Page,enabled:boolean,width=390){
  await page.setViewportSize({width,height:850});
  await page.setContent('<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}'+css+'</style></head><body><div class="official-painel"><main class="main page"><div id="fixture"></div></main></div></body></html>');
  await page.evaluate(value=>{(window as unknown as {__linksEnabled:boolean}).__linksEnabled=value;},enabled);
  await page.addScriptTag({content:bundle});
  await expect(page.locator(".pgrid .prod")).toHaveCount(2);
}

test("closed gate keeps existing card and batch controls without invoking generation",async({page})=>{
  await mount(page,false);
  await page.getByRole("button",{name:"Pegar link"}).first().click();
  await expect(page.getByText("A geração de links individuais ainda não está liberada.",{exact:false})).toBeVisible();
  await page.getByRole("button",{name:"Selecionar",exact:true}).first().click();
  await page.getByRole("button",{name:"Gerar links",exact:true}).click();
  expect(await page.evaluate(()=> (window as unknown as {__linksFixture:{calls:unknown[]}}).__linksFixture.calls)).toEqual([]);
});

test("single and batch selection copy only real fixture successes, with fallback and no regeneration",async({page},testInfo)=>{
  await mount(page,true,320);
  await page.getByRole("button",{name:"Pegar link"}).first().click();
  const field=page.getByRole("textbox",{name:"Links gerados"});
  await expect(field).toHaveValue("https://s.shopee.com.br/fixture-456");
  await expect(page.getByText("Copie os links abaixo.",{exact:false})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.screenshot({path:testInfo.outputPath("garimpo-copy-fallback-320.png"),fullPage:true});
  await page.evaluate(()=>{(window as unknown as {__linksFixture:{allowClipboard:boolean}}).__linksFixture.allowClipboard=true;});
  await page.getByRole("button",{name:"Copiar",exact:true}).click();
  await expect(field).toHaveCount(0);
  await page.getByRole("button",{name:"Selecionar",exact:true}).first().click();
  await page.getByRole("button",{name:"Selecionar",exact:true}).first().click();
  await page.getByRole("button",{name:"Gerar links",exact:true}).click();
  await expect(page.getByText("1 link gerado · 1 falha.",{exact:false})).toBeVisible();
  await expect(page.locator(".selbar")).toContainText("1 produto selecionado");
  await expect(page.locator(".prod").first().getByRole("button",{name:"Selecionar",exact:true})).toBeVisible();
  await expect(page.locator(".prod").last().getByRole("button",{name:"Selecionado",exact:true})).toBeVisible();
  const state=await page.evaluate(()=>{const s=(window as unknown as {__linksFixture:{calls:unknown[];copies:string[]}}).__linksFixture;return {calls:s.calls,copies:s.copies};});
  expect(state.calls).toEqual([{mode:"single",products:[{shopId:"123",itemId:"456"}]},{mode:"batch",products:[{shopId:"123",itemId:"456"},{shopId:"123",itemId:"457"}]}]);
  expect(state.copies).toEqual(["https://s.shopee.com.br/fixture-456","https://s.shopee.com.br/fixture-456"]);
});

test("pending request disables repeat clicks and a response after tab exit is not copied",async({page})=>{
  await mount(page,true,1440);
  await page.evaluate(()=>{const s=(window as unknown as {__linksFixture:{hold:boolean;allowClipboard:boolean}}).__linksFixture;s.hold=true;s.allowClipboard=true;});
  const button=page.getByRole("button",{name:"Pegar link"}).first();
  await button.click();
  await expect(button).toBeDisabled();
  await expect.poll(()=>page.evaluate(()=> (window as unknown as {__linksFixture:{calls:unknown[]}}).__linksFixture.calls.length)).toBe(1);
  await page.evaluate(()=>{(window as unknown as {__linksFixture:{setActive:(active:boolean)=>void}}).__linksFixture.setActive(false);});
  await expect(button).toHaveCount(0);
  await page.evaluate(()=>{(window as unknown as {__linksFixture:{release:()=>void}}).__linksFixture.release();});
  await page.evaluate(()=>{(window as unknown as {__linksFixture:{setActive:(active:boolean)=>void}}).__linksFixture.setActive(true);});
  await expect(button).toBeEnabled();
  expect(await page.evaluate(()=> (window as unknown as {__linksFixture:{copies:string[]}}).__linksFixture.copies)).toEqual([]);
});


test("revocation removes old link output and regrant starts fresh",async({page})=>{
  await mount(page,true);
  await page.getByRole("button",{name:"Pegar link"}).first().click();
  const field=page.getByRole("textbox",{name:"Links gerados"});
  await expect(field).toHaveValue("https://s.shopee.com.br/fixture-456");
  await page.evaluate(()=>{(window as unknown as {__linksFixture:{setPermissions:(r:boolean,e:boolean)=>void}}).__linksFixture.setPermissions(false,false);});
  await expect(page.getByText("Busca oficial indisponível neste ambiente.")).toBeVisible();
  await expect(field).toHaveCount(0);
  await expect(page.locator(".pgrid .prod")).toHaveCount(0);
  await page.evaluate(()=>{(window as unknown as {__linksFixture:{setPermissions:(r:boolean,e:boolean)=>void}}).__linksFixture.setPermissions(true,true);});
  await expect(page.locator(".pgrid .prod")).toHaveCount(2);
  await expect(field).toHaveCount(0);
  expect(await page.evaluate(()=> (window as unknown as {__linksFixture:{calls:unknown[]}}).__linksFixture.calls.length)).toBe(1);
});

test("late link response after permission change cannot copy into new scope",async({page})=>{
  await mount(page,true);
  await page.evaluate(()=>{const s=(window as unknown as {__linksFixture:{hold:boolean;allowClipboard:boolean}}).__linksFixture;s.hold=true;s.allowClipboard=true;});
  await page.getByRole("button",{name:"Pegar link"}).first().click();
  await expect.poll(()=>page.evaluate(()=> (window as unknown as {__linksFixture:{calls:unknown[]}}).__linksFixture.calls.length)).toBe(1);
  await page.evaluate(()=>{(window as unknown as {__linksFixture:{setPermissions:(r:boolean,e:boolean)=>void}}).__linksFixture.setPermissions(true,false);});
  await expect(page.getByRole("button",{name:"Pegar link"}).first()).toBeEnabled();
  await page.evaluate(()=>{(window as unknown as {__linksFixture:{release:()=>void}}).__linksFixture.release();});
  await page.getByRole("button",{name:"Pegar link"}).first().click();
  await expect(page.getByText("A geração de links individuais ainda não está liberada.",{exact:false})).toBeVisible();
  expect(await page.evaluate(()=> (window as unknown as {__linksFixture:{copies:string[]}}).__linksFixture.copies)).toEqual([]);
});
