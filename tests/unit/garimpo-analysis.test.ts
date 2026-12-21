import { describe, expect, it } from "vitest";
import { blankCriteria, formatGarimpoCurrency, matchesOffer, parseCriteria, simulate } from "@/lib/affiliate/garimpo-analysis";

describe("Garimpo local analysis", () => {
  it("formats BRL in cents without rounding source values for filters or campaign calculations", () => {
    const commission = 14.5167;
    expect(formatGarimpoCurrency(String(commission))).toBe("R$\u00a014,52");
    expect(formatGarimpoCurrency(0)).toBe("R$\u00a00,00");
    expect(formatGarimpoCurrency(-1.235)).toBe("-R$\u00a01,24");
    expect(formatGarimpoCurrency("invalid")).toBe("Não informado");
    expect(formatGarimpoCurrency(Infinity)).toBe("Não informado");
    expect(matchesOffer(43.99,0,commission,{minimum:null,maximum:null,sales:null,commission:14.52})).toBe(false);
    expect(simulate(commission,{spend:0,conversions:3,target:0})?.revenue).toBe(43.5501);
  });
  it("handles Brazilian decimals, ranges and partial campaigns", () => {
    expect(parseCriteria({...blankCriteria, minimum:"1,25", spend:"0"})).toMatchObject({
      values:{minimum:1.25}, scenario:null, incomplete:true
    });
    expect(parseCriteria({...blankCriteria, minimum:"6", maximum:"5"})).toHaveProperty("error");
    expect(parseCriteria({...blankCriteria, conversions:"1.5"})).toHaveProperty("error");
    expect(parseCriteria({...blankCriteria, spend:"-1"})).toHaveProperty("error");
  });
  it("keeps zero distinct from missing signals", () => {
    const filter = {minimum:0, maximum:15, sales:0, commission:0};
    expect(matchesOffer(15,0,0,filter)).toBe(true);
    expect(matchesOffer(16,0,0,filter)).toBe(false);
    expect(matchesOffer(5,null,0,filter)).toBe(false);
    expect(matchesOffer(5,3,null,filter)).toBe(false);
  });
  it("models an individual campaign with a target", () => {
    expect(simulate(12.5,{spend:50, conversions:6, target:25})).toEqual({
      revenue:75, net:25, roi:50, breakEven:4, meetsGoal:true
    });
    expect(simulate(12.5,{spend:50, conversions:6, target:26})?.meetsGoal).toBe(false);
  });
  it("does not invent returns, sales or commissions", () => {
    const scenario = {spend:12, conversions:0, target:0};
    expect(simulate(null,scenario)).toBeNull();
    expect(simulate(0,scenario)).toMatchObject({breakEven:null,roi:-100,meetsGoal:false});
    expect(simulate(3,{...scenario,spend:0})).toMatchObject({breakEven:0,roi:null,meetsGoal:false});
    expect(simulate(0.1,{...scenario,spend:0.3,conversions:3})).toMatchObject({net:0,breakEven:3,meetsGoal:false});
  });
});
