// Explicit operator diagnostic, no dispatch and no model download.
// Run from repo root: node --conditions=react-server --experimental-strip-types scripts/comfy-preflight.mjs 8188
import { inspectLocalComfy } from "../src/lib/affiliate/comfy-preflight.ts";

const raw=process.argv[2]??"8188";
if(process.argv.length>3||!/^\d{1,5}$/.test(raw)||Number(raw)<1||Number(raw)>65535) {
  console.error("Porta local inválida.");
  process.exitCode=2;
} else {
  const result=await inspectLocalComfy(Number(raw));
  console.log(JSON.stringify(result,null,2));
  if(result.status!=="inventory_report"||!result.acceleratorReported||
    !result.image.inventoryComplete||!result.video.inventoryComplete)process.exitCode=2;
}
