import { describe, expect, it } from "vitest";
import { catalogRequest, offerCardValues, officialCatalogRows, trustedShopeeImage, garimpoSelectionRequest, type CatalogProduct, type CatalogPage } from "@/components/official/product-catalog";
import { normalizeShopeeAffiliateOffer } from "@/lib/affiliate/shopee-offer-adapter";
import type { ShopeeAffiliateProduct } from "@/lib/shopee-affiliate-api";

const fixture: ShopeeAffiliateProduct = {
  itemId: "123", shopId: "456", shopName: "Loja teste", shopType: 1,
  productName: "Produto sintético", productLink: "https://shopee.com.br/product/456/123",
  offerLink: "https://shopee.com.br/product/456/123", imageUrl: "https://cf.shopee.com.br/file/a",
  priceMin: "49.90", priceMax: "59.90", priceDiscountRate: "0",
  sales: 321, ratingStar: 4.8, periodStartTime: null, periodEndTime: null,
  commissionRate: "0.12", sellerCommissionRate: "0.1", shopeeCommissionRate: "0.02", commission: "3.25"
};
function row(patch: Partial<ShopeeAffiliateProduct> = {}): CatalogProduct {
  const offer = normalizeShopeeAffiliateOffer({...fixture,...patch}, "2026-12-24T20:00:00Z");
  return { itemId: offer.product.externalId!, normalizedOffer: offer } as CatalogProduct;
}
describe("official product catalog adapter", () => {
  it("uses the reported price range and provider commission rather than multiplying price by rate", () => {
    const values = offerCardValues(row().normalizedOffer);
    expect(values.price).toMatch(/A partir de R\$\s*49,90/);
    expect(values.rate).toBe("Comissão até 12%");
    expect(values.commission).toMatch(/Até R\$\s*3,25/);
  });
  it("never substitutes zero for unavailable values, but preserves real zero", () => {
    const missing = row({priceMin:"",priceMax:"",commission:"",commissionRate:""}).normalizedOffer;
    expect(offerCardValues(missing)).toMatchObject({price:"Preço não informado",rate:"Comissão não informada",commission:"Valor não informado"});
    expect(offerCardValues(row({commission:"0",commissionRate:"0"}).normalizedOffer).commission).toMatch(/R\$\s*0,00/);
  });
  it("rejects misleading image hosts, tracking credentials and non-HTTPS URLs", () => {
    expect(trustedShopeeImage("https://down-br.img.susercontent.com/file/abc")).toContain("susercontent.com");
    for (const value of ["https://shopee.com.br.evil.test/a","https://evil.test/a","http://shopee.com.br/a","https://name:pass@shopee.com.br/a","https://shopee.com.br:123/a"]) expect(trustedShopeeImage(value)).toBeNull();
  });
  it("dedupes by shop and item, excludes non-official records, sorts unknown values last", () => {
    const first = row({itemId:"123",commissionRate:"0.03"});
    const second = row({itemId:"123",shopId:"789",commissionRate:"0.2"});
    const unknown = row({itemId:"456",commissionRate:""});
    const partner = row({itemId:"888"}); partner.normalizedOffer.source.channel = "approved_partner_api";
    expect(officialCatalogRows([first, second, unknown, partner, first], "com")).toEqual([second,first,unknown]);
    expect(officialCatalogRows([row({priceMin:""}),row({itemId:"9",priceMin:"10"})],"pre")[0].itemId).toBe("9");
  });
  it("requests featured and search explicitly; preserves negotiated page size and order", () => {
    expect(catalogRequest("")).toEqual({featured:true,page:1});
    expect(catalogRequest("  fone ")).toEqual({keyword:"fone",page:1});
    const previous: CatalogPage = {status:"success",products:[],page:1,pageSize:10,searchSort:2,hasNextPage:true};
    expect(catalogRequest("fone",2,previous)).toEqual({keyword:"fone",page:2,pageSize:10,searchSort:2});
    expect(catalogRequest("",2,previous)).toEqual({featured:true,page:2,pageSize:10});
    expect(catalogRequest("fone",1,previous,true)).toEqual({keyword:"fone",page:1,pageSize:10,searchSort:2});
  });
});

describe("official Garimpo selection",()=>{
  it("passes only canonical product IDs from displayed rows",()=>{
    const products=[row(),row({itemId:"124"})];
    expect(garimpoSelectionRequest(products,new Set(["456:123","456:124"]),"batch")).toEqual({mode:"batch",products:[{shopId:"456",itemId:"123"},{shopId:"456",itemId:"124"}]});
    expect(garimpoSelectionRequest(products,new Set(["456:124"]),"single")).toEqual({mode:"single",products:[{shopId:"456",itemId:"124"}]});
  });
  it("rejects stale, duplicate, non-official or excessive selection",()=>{
    const official=row();
    const partner={...official,normalizedOffer:{...official.normalizedOffer,source:{...official.normalizedOffer.source,channel:"approved_partner_api" as const}}};
    expect(garimpoSelectionRequest([official],new Set(["456:999"]),"batch")).toBeNull();
    expect(garimpoSelectionRequest([official,official],new Set(["456:123"]),"batch")).toBeNull();
    expect(garimpoSelectionRequest([partner],new Set(["456:123"]),"single")).toBeNull();
    const rows=Array.from({length:51},(_,i)=>row({itemId:String(i+1)}));
    expect(garimpoSelectionRequest(rows,new Set(rows.map((_,i)=>"456:"+String(i+1))),"batch")).toBeNull();
  });
});
