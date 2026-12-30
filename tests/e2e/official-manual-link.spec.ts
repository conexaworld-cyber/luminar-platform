import {expect,test,type Page} from "@playwright/test";
import {build} from "esbuild";
import {readFileSync} from "node:fs";

const css=readFileSync("src/components/official/painel.css","utf8");
let bundle:string;
type Fixture={calls:unknown[];copies:string[];hold:boolean;release?:()=>void;allowClipboard:boolean};
const state=(page:Page)=>page.evaluate(()=>{const f=(window as unknown as {fixture:Fixture}).fixture;return {calls:f.calls,copies:f.copies};});
test.beforeAll(async()=>{
  const compiled=await build({
    stdin:{contents:`
      import React,{useState} from "react";
      import {createRoot} from "react-dom/client";
      import {OfficialManualLinkDialog} from "./src/components/official/official-manual-link-dialog";
      const f=window.fixture={calls:[],copies:[],hold:false,allowClipboard:false};
      Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{
        if(!f.allowClipboard) throw new Error("denied"); f.copies.push(text);
      }}});
      function App(){const [open,setOpen]=useState(false);const [enabled,setEnabled]=useState(window.fixtureEnabled);f.setEnabled=setEnabled;return <>
        <button onClick={()=>setOpen(true)}>Abrir gerador</button>
        <OfficialManualLinkDialog open={open} enabled={enabled} onClose={()=>setOpen(false)}/>
      </>;}
      createRoot(document.getElementById("fixture")).render(<App/>);
    `,resolveDir:process.cwd(),loader:"tsx"},
    bundle:true,write:false,platform:"browser",jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},
    plugins:[{name:"disposable-action",setup(build){
      build.onResolve({filter:/^@\/app\/actions\/shopee-garimpo-links$/},args=>({path:args.path,namespace:"fixture"}));
      build.onLoad({filter:/.*/,namespace:"fixture"},()=>({loader:"js",contents:`
        export async function generateManualShopeeAffiliateLink(request){
          const f=window.fixture;f.calls.push(request);
          if(f.hold) await new Promise(resolve=>{f.release=resolve;});
          return {status:"success",total:1,successCount:1,history:"saved",items:[{shopId:"123",itemId:"456",status:"success",url:"https://s.shopee.com.br/fixture"}]};
        }`}));
    }}]
  });
  bundle=compiled.outputFiles[0].text;
});
async function mount(page:Page,enabled:boolean,width=390) {
  await page.setViewportSize({width,height:760});
  await page.setContent('<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}'+css+'</style></head><body><div class="official-painel"><div id="fixture"></div></div></body></html>');
  await page.evaluate(value=>{(window as unknown as {fixtureEnabled:boolean}).fixtureEnabled=value;},enabled);
  await page.addScriptTag({content:bundle});
  await page.getByRole("button",{name:"Abrir gerador"}).click();
  return page.getByRole("dialog",{name:"Gerar link"});
}

test("hosted gate and unsupported marketplace never call generator; Escape restores focus",async({page})=>{
  const dialog=await mount(page,false);
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Endereço do produto").fill("https://shopee.com.br/product/123/456");
  await dialog.getByRole("button",{name:"Gerar link"}).click();
  await expect(dialog.getByRole("status")).toContainText("ainda não está liberada");
  await dialog.getByLabel("Marketplace").selectOption("Amazon");
  await dialog.getByRole("button",{name:"Gerar link"}).click();
  await expect(dialog.getByRole("status")).toContainText("marketplace ainda não está disponível");
  expect((await state(page)).calls).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("button",{name:"Abrir gerador"})).toBeFocused();
});
test("validates URL, copies validated result explicitly and supports mobile",async({page},testInfo)=>{
  const dialog=await mount(page,true,320);
  const field=dialog.getByLabel("Endereço do produto");
  const generate=dialog.getByRole("button",{name:"Gerar link"});
  await field.fill("https://s.shopee.com.br/redirect");await generate.click();
  await expect(dialog.getByRole("status")).toContainText("Links encurtados não são aceitos");
  expect((await state(page)).calls).toEqual([]);
  await field.fill("https://shopee.com.br/product/123/456");await generate.click();
  await expect(dialog.locator(".out b")).toHaveText("https://s.shopee.com.br/fixture");
  expect(await dialog.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true);
  await page.screenshot({path:testInfo.outputPath("manual-link-320.png")});
  await dialog.getByRole("button",{name:"Copiar"}).click();
  await expect(dialog.getByRole("status")).toContainText("Selecione e copie");
  await page.evaluate(()=>{(window as unknown as {fixture:Fixture}).fixture.allowClipboard=true;});
  await dialog.getByRole("button",{name:"Copiar"}).click();
  await expect(dialog.getByRole("status")).toContainText("Link copiado");
  expect(await state(page)).toEqual({calls:[{marketplace:"shopee",url:"https://shopee.com.br/product/123/456"}],copies:["https://s.shopee.com.br/fixture"]});
});
test("closing and reopening while pending prevents duplicate and discards late result",async({page})=>{
  const dialog=await mount(page,true,1440);
  await page.evaluate(()=>{(window as unknown as {fixture:Fixture}).fixture.hold=true;});
  await dialog.getByLabel("Endereço do produto").fill("https://shopee.com.br/product/123/456");
  await dialog.getByRole("button",{name:"Gerar link"}).click();
  await expect(dialog.getByRole("button",{name:"Gerar link"})).toBeDisabled();
  await dialog.getByRole("button",{name:"Fechar"}).click();
  await page.getByRole("button",{name:"Abrir gerador"}).click();
  await expect(dialog.getByRole("button",{name:"Gerar link"})).toBeDisabled();
  await page.evaluate(()=>{(window as unknown as {fixture:Fixture}).fixture.release?.();});
  await expect(dialog.getByRole("button",{name:"Gerar link"})).toBeEnabled();
  await expect(dialog.locator(".out")).toHaveCount(0);
  expect((await state(page)).calls).toHaveLength(1);
});


test("permission regrant opens a fresh manual dialog without past links",async({page})=>{
  const dialog=await mount(page,true);
  await dialog.getByLabel("Endereço do produto").fill("https://shopee.com.br/product/123/456");
  await dialog.getByRole("button",{name:"Gerar link"}).click();
  await expect(dialog.getByText("https://s.shopee.com.br/fixture",{exact:true})).toBeVisible();
  await page.evaluate(()=>{(window as unknown as {fixture:{setEnabled:(enabled:boolean)=>void}}).fixture.setEnabled(false);});
  await expect(dialog.getByText("https://s.shopee.com.br/fixture",{exact:true})).toHaveCount(0);
  await expect(dialog.getByLabel("Endereço do produto")).toHaveValue("");
  await page.evaluate(()=>{(window as unknown as {fixture:{setEnabled:(enabled:boolean)=>void}}).fixture.setEnabled(true);});
  await expect(dialog.getByLabel("Endereço do produto")).toHaveValue("");
  await expect(dialog.getByText("https://s.shopee.com.br/fixture",{exact:true})).toHaveCount(0);
  expect((await state(page)).calls.length).toBe(1);
});
