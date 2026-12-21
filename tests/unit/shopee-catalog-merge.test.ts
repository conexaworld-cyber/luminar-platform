import { describe, expect, it } from "vitest";
import { catalogIdentity, mergeShopeeCatalog, uniqueCatalogPage } from "@/lib/affiliate/shopee-catalog-merge";
const offer = (shop: string, item: string, channel = "official_api", title = "Teclado") => ({
  title, normalizedOffer: {shop:{externalId:shop},product:{externalId:item},source:{channel}}
});
const partner = (shop:string,item:string,title?:string)=>offer(shop,item,"approved_partner_api",title);
describe("Shopee catalog source arbitration",()=>{
  it("keeps the official record when both providers offer the same identity",()=>{
    const primary=offer("1","2");
    expect(mergeShopeeCatalog([primary,primary],[partner("1","2","different"),partner("1","3")],50))
      .toEqual([primary,partner("1","3")]);
  });
  it("respects distinct shops, capacity, invalid identities and actual source",()=>{
    expect(mergeShopeeCatalog([offer("1","2")],[partner("2","2"),partner("0","9"),offer("2","3"),partner("2","4")],2))
      .toEqual([offer("1","2"),partner("2","2")]);
    expect(catalogIdentity(offer("0","2"))).toBeNull();
    expect(mergeShopeeCatalog([],[partner("3","4"),partner("3","4"),offer("1","9")],50)).toEqual([partner("3","4")]);
  });
  it("does not duplicate earlier pages, and allows back navigation",()=>{
    const pages=new Map<number,Set<string>>();
    const first=[offer("1","1"),partner("2","2")];
    expect(uniqueCatalogPage(pages,1,first)).toEqual(first);
    expect(uniqueCatalogPage(pages,2,[offer("2","2"),offer("1","3"),offer("1","3")])).toEqual([offer("1","3")]);
    expect(uniqueCatalogPage(pages,1,first)).toEqual(first);
    expect(uniqueCatalogPage(pages,2,[offer("1","3"),offer("1","4")])).toEqual([offer("1","3"),offer("1","4")]);
    pages.clear();
    expect(uniqueCatalogPage(pages,1,[offer("2","2")])).toEqual([offer("2","2")]);
  });
});
