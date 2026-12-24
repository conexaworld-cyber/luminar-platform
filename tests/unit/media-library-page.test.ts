import { describe, expect, it } from "vitest";
import { libraryHref, libraryPage, parseLibraryQuery, type LibraryItem } from "@/lib/affiliate/media-library-page";
const time = "2026-12-22T12:00:00+00:00";
const rows: LibraryItem[] = Array.from({length:21},(_,i)=>({
  assetId:"ca500000-0000-4000-8000-"+String(100-i).padStart(12,"0"),registeredAt:time,
  mime:i%2?"video/mp4":"image/png",productName:"Produto "+i,byteLength:100
}));
describe("media library page",()=>{
  it("defaults to all and validates paired cursor",()=>{
    expect(parseLibraryQuery({})).toEqual({filter:"todos",cursor:null});
    expect(parseLibraryQuery({antes:time})).toBeNull();
    expect(parseLibraryQuery({tipo:["todos","videos"]})).toBeNull();
    expect(parseLibraryQuery({tipo:"other"})).toBeNull();
    expect(parseLibraryQuery({antes:"invalid",id:rows[0].assetId})).toBeNull();
    expect(parseLibraryQuery({antes:time,id:"../private"})).toBeNull();
  });
  it("paginates 20 matching results and preserves the selected format",()=>{
    const matching=rows.map(row=>({...row,mime:"video/mp4" as const}));
    const page=libraryPage(matching);
    expect(page.items).toHaveLength(20);
    expect(page.items.every(r=>r.mime==="video/mp4")).toBe(true);
    expect(page.next).toEqual({registeredAt:time,assetId:matching[19].assetId});
    const url=new URL(libraryHref("videos",page.next),"https://example.invalid");
    expect(parseLibraryQuery(Object.fromEntries(url.searchParams))).toEqual({filter:"videos",cursor:page.next});
    expect(libraryPage(rows.slice(0,20)).next).toBeNull();
    expect(libraryHref("imagens")).toBe("/affiliate/studio/biblioteca?tipo=imagens");
    expect(libraryPage([])).toEqual({items:[],next:null});
  });
});
