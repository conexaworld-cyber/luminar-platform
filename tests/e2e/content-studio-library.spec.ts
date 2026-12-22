import { expect, test } from "@playwright/test";

for (const width of [390, 768, 1440]) {
  test(`Studio library is honest, private and responsive at ${width}px`, async ({page}, testInfo)=>{
    await page.setViewportSize({width,height:900});
    await page.goto("/affiliate/studio");
    const library = page.getByRole("link",{name:"Minha biblioteca"});
    await expect(library).toBeVisible();
    await library.focus();
    await expect(library).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading",{name:"Minha biblioteca"})).toBeVisible();
    await expect(page.getByRole("heading",{name:"Biblioteca em preparação"})).toBeVisible();
    await expect(page.getByRole("link",{name:/Baixar/})).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:testInfo.outputPath("library-"+width+".png"),fullPage:true});
    await page.getByRole("link",{name:"Voltar ao Estúdio"}).click();
    await expect(page.getByRole("heading",{name:"Estúdio de conteúdo"})).toBeVisible();
  });
}
test("private file endpoint fails closed without the local gate",async({request})=>{
  const r=await request.get("/api/affiliate/studio/library/ca500000-0000-4000-8000-000000000001");
  expect(r.status()).toBe(404);
  expect(r.headers()["cache-control"]).toBe("private, no-store");
  expect(await r.text()).toBe("Arquivo indisponível.");
});
