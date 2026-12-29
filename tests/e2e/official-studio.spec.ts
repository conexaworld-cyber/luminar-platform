import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/components/official/painel.css"), "utf8");
let bundle: string;

test.beforeAll(async () => {
  const compiled = await build({
    stdin: { contents: `
      import React,{useState} from "react";
      import {createRoot} from "react-dom/client";
      import {OfficialProducts} from "./src/components/official/official-products";
      import {OfficialStudio} from "./src/components/official/official-studio";
      const state=window.__studioFixture={calls:[],copies:[],historyCalls:0,historyResult:{status:"ready",items:[
        {jobKey:"a".repeat(64),productName:"Criação sintética A",format:"video",status:"reconciliation_required",creditState:"reserved",assetId:null,createdAt:"2026-12-28T12:00:00Z"},
        {jobKey:"b".repeat(64),productName:"Criação sintética B",format:"image",status:"succeeded",creditState:"captured",assetId:"ca500000-0000-4000-8000-000000000001",createdAt:"2026-12-28T12:00:00Z"},
        {jobKey:"c".repeat(64),productName:"Criação sem arquivo",format:"image",status:"succeeded",creditState:"unverified",assetId:null,createdAt:"2026-12-28T12:00:00Z"},
        {jobKey:"d".repeat(64),productName:"Criação com falha confirmada",format:"video",status:"failed",creditState:"released",assetId:null,createdAt:"2026-12-28T12:00:00Z"}
      ]}};
      const loadHistory=async()=>{state.historyCalls++;return state.historyResult;};
      Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{state.copies.push(text);}}});
      function App(){
        const [name,setName]=useState("");
        const [studio,setStudio]=useState(window.__startStudio);
        return <><OfficialProducts released={window.__released} active={!studio} linksEnabled={false} onStudio={name=>{setName(name);setStudio(true);}}/>
          {studio&&<OfficialStudio released={window.__released} initialProductName={name} loadHistory={window.__historyEnabled?loadHistory:undefined}/>}</>;
      }
      createRoot(document.getElementById("fixture")).render(<App/>);
    `, resolveDir: process.cwd(), loader: "tsx" },
    bundle: true, write: false, platform: "browser", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' },
    plugins: [{ name: "local-fixtures", setup(build) {
      build.onResolve({ filter: /^@\/app\/actions\/shopee-garimpo(-links)?$|^next\/link$/ }, args => ({ path: args.path, namespace: "fixture" }));
      build.onLoad({ filter: /.*/, namespace: "fixture" }, args => {
        if (args.path === "next/link") return { loader: "jsx", resolveDir: process.cwd(), contents: 'import React from "react"; export default function Link(props){return <a {...props}/>;}' };
        if (args.path.endsWith("-links")) return { loader: "js", contents: 'export async function generateGarimpoAffiliateLinks(){throw new Error("Unexpected link generation");}' };
        return { loader: "js", contents: `
          export async function searchShopeeGarimpo(request){
            window.__studioFixture.calls.push(request);
            const products=[{normalizedOffer:{marketplaceId:"shopee",shop:{externalId:"123"},product:{externalId:"456",title:"Produto sintético",imageUrl:null},pricing:{min:{value:10},max:{value:10},currencyCode:"BRL"},commission:{rate:{value:10},perSale:{value:1},currencyCode:"BRL"},source:{channel:"official_api"},fetchedAt:"2026-12-27T12:00:00Z"}}];
            return {status:"success",products,page:1,pageSize:50,hasNextPage:false};
          }` };
      });
    }}],
  });
  bundle = compiled.outputFiles[0].text;
});
async function mount(page: Page, width: number, studio: boolean, released = true, historyEnabled = false) {
  await page.setViewportSize({width,height:900});
  await page.setContent('<style>'+css+'</style><div class="official-painel"><main class="page" id="fixture"></main></div>');
  await page.evaluate(({studio,released,historyEnabled}) => Object.assign(window,{__startStudio:studio,__released:released,__historyEnabled:historyEnabled}),{studio,released,historyEnabled});
  await page.addScriptTag({content:bundle});
}

for (const width of [1440, 320]) test(`Garimpo to official Studio briefing at ${width}px`, async ({page}, testInfo) => {
  await mount(page,width,false);
  await page.getByRole("button",{name:"Selecionar",exact:true}).click();
  await page.getByRole("button",{name:"Estúdio",exact:true}).click();
  await expect(page.locator(".picked")).toContainText("Produto sintético");
  await page.getByRole("button",{name:"10s Mais créditos"}).click();
  await expect(page.getByText("10 segundos não está disponível.",{exact:false})).toBeVisible();
  await page.getByRole("button",{name:"Gerar vídeo",exact:true}).click();
  await expect(page.locator(".copybox")).toContainText("8 segundos");
  await expect(page.getByText("Briefing organizado.",{exact:false})).toBeVisible();
  await page.getByRole("button",{name:"Copiar texto",exact:true}).click();
  const state=await page.evaluate(()=> (window as unknown as {__studioFixture:{calls:unknown[];copies:string[]}}).__studioFixture);
  expect(state.calls).toHaveLength(1);
  expect(state.copies[0]).toContain("nenhum arquivo de mídia foi gerado");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.screenshot({path:testInfo.outputPath(`official-studio-${width}.png`),fullPage:true});
  await page.getByRole("button",{name:"Imagem",exact:true}).click();
  await expect(page.locator(".copybox")).toHaveCount(0);
  await page.getByRole("button",{name:"Gerar imagem",exact:true}).click();
  await expect(page.locator(".copybox")).toContainText("Imagem estática");
});

test("explicit search, no request on typing, select result, and validate free prompt",async({page})=>{
  await mount(page,1024,true);
  await page.getByRole("searchbox",{name:"Pesquisar produto"}).fill("produto");
  expect(await page.evaluate(()=> (window as unknown as {__studioFixture:{calls:unknown[]}}).__studioFixture.calls)).toEqual([]);
  await page.getByRole("searchbox").press("Enter");
  await page.getByRole("button",{name:"Produto sintético Shopee"}).click();
  await page.getByRole("button",{name:"Livre Escreva seu prompt"}).click();
  await page.getByRole("button",{name:"Gerar vídeo",exact:true}).click();
  await expect(page.getByText("Escreva seu prompt para organizar o roteiro.")).toBeVisible();
  await page.getByLabel("Seu prompt").fill("Mostrar detalhes.");
  await page.getByRole("button",{name:"Gerar vídeo",exact:true}).click();
  await expect(page.locator(".copybox")).toContainText("Mostrar detalhes.");
});

test("closed catalog stays closed without a synthetic offer or generation",async({page})=>{
  await mount(page,390,true,false);
  await page.getByRole("searchbox").fill("produto");
  await page.getByRole("button",{name:"Pesquisar",exact:true}).click();
  await expect(page.getByText("Busca oficial indisponível",{exact:false})).toBeVisible();
  await page.getByRole("button",{name:"Gerar vídeo",exact:true}).click();
  await expect(page.getByText("Escolha um produto antes de organizar o briefing.")).toBeVisible();
  await expect(page.locator(".copybox")).toHaveCount(0);
  expect(await page.evaluate(()=> (window as unknown as {__studioFixture:{calls:unknown[]}}).__studioFixture.calls)).toEqual([]);
});

test("private history displays durable statuses and removes old rows on denied refresh",async({page},testInfo)=>{
  await mount(page,320,true,true,true);
  const history=page.locator(".studio-history");
  await expect(history).toContainText("Em verificação");
  await expect(history.getByText("Créditos reservados",{exact:true})).toBeVisible();
  await expect(history.getByText("Créditos cobrados",{exact:true})).toBeVisible();
  await expect(history.getByText("Créditos liberados",{exact:true})).toBeVisible();
  await expect(history.getByText("Situação dos créditos em verificação",{exact:true})).toBeVisible();
  await expect(history).toContainText("Concluída");
  await expect(history.getByRole("link")).toHaveCount(1);
  await expect(history.getByRole("link",{name:"Baixar Criação sintética B"})).toHaveAttribute("href","/api/affiliate/studio/library/ca500000-0000-4000-8000-000000000001");
  await expect(history.getByText("Arquivo indisponível")).toBeVisible();
  await expect(history.getByRole("link",{name:"Baixar Criação sem arquivo"})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.screenshot({path:testInfo.outputPath("official-private-history-320.png"),fullPage:true});
  await page.evaluate(()=>{Object.assign((window as unknown as {__studioFixture:object}).__studioFixture,{historyResult:{status:"denied"}});});
  await history.getByRole("button",{name:"Atualizar"}).click();
  await expect(history).toContainText("Acesso às criações indisponível.");
  await expect(history.getByText("Criação sintética A")).toHaveCount(0);
  await expect(history.getByRole("link")).toHaveCount(0);
  await page.evaluate(()=>{Object.assign((window as unknown as {__studioFixture:object}).__studioFixture,{historyResult:{status:"ready",items:[]}});});
  await history.getByRole("button",{name:"Atualizar"}).click();
  await expect(history).toContainText("Nenhuma criação de mídia encontrada.");
});


test("official Studio exports both free briefings offline without another HTTP request", async ({page, context}) => {
  await mount(page,390,false);
  await page.getByRole("button",{name:"Selecionar",exact:true}).click();
  await page.getByRole("button",{name:"Estúdio",exact:true}).click();
  await expect(page.locator(".picked")).toContainText("Produto sintético");
  const externalRequests: string[] = [];
  // The product is selected; from here even the catalog is unavailable.
  // All preparation/export must remain in the browser.
  page.on("request", request => {
    if (/^https?:/.test(request.url())) externalRequests.push(request.method());
  });
  await context.setOffline(true);
  try {
    for (const [button, format] of [["Gerar vídeo","8 segundos"],["Gerar imagem","Imagem estática"]] as const) {
      if (button === "Gerar imagem") {
        await page.getByRole("button",{name:"Imagem",exact:true}).click();
        await expect(page.locator(".copybox")).toHaveCount(0);
      }
      await page.getByRole("button",{name:button,exact:true}).click();
      const text = page.locator(".copybox p");
      await expect(text).toContainText(format);
      await expect(text).toContainText("nenhum arquivo de mídia foi gerado ou publicado");
      await expect(page.locator("form").getByRole("status").filter({hasText:"nenhum crédito foi consumido."})).toBeVisible();
      const downloadable = page.waitForEvent("download");
      await page.getByRole("button",{name:"Baixar texto",exact:true}).click();
      const download = await downloadable;
      expect(download.suggestedFilename()).toBe("luminar-briefing.txt");
      expect(await readFile(await download.path(),"utf8")).toBe(await text.textContent());
    }
    const state = await page.evaluate(() => (window as unknown as {__studioFixture:{calls:unknown[];historyCalls:number}}).__studioFixture);
    expect(state.calls).toHaveLength(1);
    expect(state.historyCalls).toBe(0);
    expect(externalRequests).toEqual([]);
  } finally {
    await context.setOffline(false);
  }
});
