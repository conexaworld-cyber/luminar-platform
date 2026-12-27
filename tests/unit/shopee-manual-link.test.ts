import { describe,expect,it } from "vitest";
import { parseManualShopeeProductUrl } from "@/lib/affiliate/shopee-manual-link";

describe("direct product identity only",()=>{
  it.each([
    "https://shopee.com.br/product/123/456",
    "https://www.shopee.com.br/product/123/456/?affiliate=someone#fragment",
    "https://shopee.com.br/Produto-Legal-i.123.456?utm_source=external",
    " https://SHOPEE.COM.BR/product/123/456 "
  ])("extracts only product IDs from %s",url=>{
    expect(parseManualShopeeProductUrl(url)).toEqual({shopId:"123",itemId:"456"});
  });
  it.each([
    "http://shopee.com.br/product/123/456","https://shopee.com.br.evil.test/product/123/456",
    "https://shopee.com.br@evil.test/product/123/456","https://user@shopee.com.br/product/123/456",
    "https://shopee.com.br:443/product/123/456","https://s.shopee.com.br/short",
    "https://shope.ee/product/123/456","https://shopee.com.br/?next=/product/123/456",
    "https://shopee.com.br/a/../product/123/456","https://shopee.com.br/%2e/product/123/456",
    "https://shopee.com.br/product/123%2f456","https://shopee.com.br/product/0123/456",
    "https://shopee.com.br/product/123/0","https://shopee.com.br/product/123/456/extra",
    "https://shopee.com.br/product/123/456\\@evil.test","https://shopee.com.br/product/123/45\n6",
    "https://shopee.com.br/product/123/"+ "9".repeat(31),
    "https://shopee.com.br/product/123/456?"+"x".repeat(2048),
    "javascript:alert(1)",""
  ])("rejects unsafe or unsupported input %s",url=>{expect(parseManualShopeeProductUrl(url)).toBeNull();});
});
