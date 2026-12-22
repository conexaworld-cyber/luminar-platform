// Offline-only operator pilot. No credential access, network or live dispatch.
// Run: node --conditions=react-server --experimental-strip-types scripts/studio-video-pilot.mjs [plan|simulate|simulate-loss]
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { planSyntheticVideoPilot, runSyntheticVideoPilot, createLocalPilotJournal } from "../src/lib/affiliate/media-video-pilot.ts";

const mode=process.argv[2]??"plan";
if(process.argv.length>3||!["plan","simulate","simulate-loss"].includes(mode)){
  console.error("Modo inválido. Somente plan, simulate ou simulate-loss; não existe modo pago.");
  process.exitCode=2;
}else{
  const spec={pilotId:randomUUID(),providers:["grok-imagine-video-1.5-lite","fal-minimax-h3-max"],budgetCents:200};
  const plan=planSyntheticVideoPilot(spec);
  const summary={mode,priceDate:plan.priceDate,estimatedCents:plan.estimatedCents,
    allowanceCents:plan.allowanceCents,withinAllowance:plan.withinAllowance,
    providers:plan.items.map(x=>({provider:x.provider,estimatedCents:x.estimatedCents})),actualCostCents:0,realGeneration:false};
  if(mode==="plan") console.log(JSON.stringify(summary,null,2));
  else {
    const dir=await mkdtemp(join(tmpdir(),"luminar-video-pilot-"));
    try{
      const journal=await createLocalPilotJournal(dir);
      let calls=0;
      const ports={journal,simulateSubmit:async()=>{
        calls++;
        if(mode==="simulate-loss") throw new Error("simulated response loss");
        return {request_id:"synthetic-"+calls};
      }};
      const approval={pilotId:spec.pilotId,budgetCents:spec.budgetCents,priceReviewedOn:plan.priceDate,mode:"simulation_only"};
      const first=await runSyntheticVideoPilot(spec,approval,ports);
      const replay=await runSyntheticVideoPilot(spec,approval,ports);
      console.log(JSON.stringify({...summary,first,replay,simulatedCalls:calls},null,2));
      if(replay.kind!=="held"||calls!==(mode==="simulate-loss"?1:2)||first.kind!==(mode==="simulate-loss"?"held":"recorded")) process.exitCode=2;
    }finally{
      // Only this disposable synthetic directory; never delete real evidence.
      await rm(dir,{recursive:true,force:true});
    }
  }
}
