import fs from "node:fs";
import path from "node:path";

const file = path.resolve("uxpilot/controls/effect.js");
if (!fs.existsSync(file)) {
  console.error("Missing uxpilot/controls/effect.js. Copy the original effect.js from the UX Pilot ZIP first.");
  process.exit(1);
}
let source = fs.readFileSync(file, "utf8");
if (source.includes("uxp-effect:mode") && source.includes("uxp-effect:slider") && source.includes("uxp-effect:ship")) {
  console.log("UX Pilot bridge is already installed.");
  process.exit(0);
}
const schemaOld = "var tc=[];";
const schemaNew = 'Object.assign(Uo,{options:["Thinking","Searching","Coding","Writing"],value:0,min:0,max:100,ticks:41,label:"Amount"});Object.assign(Pi,{options:{},value:{type:"number"},min:{type:"number"},max:{type:"number"},ticks:{type:"number"},label:{type:"string"}});var tc=[];';
if (source.split(schemaOld).length !== 2) {
  console.error("Could not find the expected UX Pilot settings-schema marker. No changes were written.");
  process.exit(1);
}
source = source.replace(schemaOld, schemaNew);
const adapterOld = ':{},y=k=>{o.clearTimeout(d),f=!1,u?.dispose(),g.replaceChildren(),h(),u=oc[sn(i)](g,{delay:3600,...M(sn(i),!0)}),u.replay?.(k?-60:.05)}';
const adapterNew = ':k==="mode"?{options:i.options??["Thinking","Searching","Coding","Writing"],value:i.value??0,label:i.label??"Mode",change(B,F){if(!O||p)return;s.dispatchEvent(new o.CustomEvent("uxp-effect:mode",{bubbles:!0,detail:{index:B,label:F}}))}}:k==="slider"?{min:i.min??0,max:i.max??100,ticks:i.ticks??41,value:i.value??0,label:i.label??"Amount",change(B){if(!O||p)return;s.dispatchEvent(new o.CustomEvent("uxp-effect:slider",{bubbles:!0,detail:{value:B}}))}}:k==="ship"?{label:i.label??"Ship",shipped(){if(!O||p)return;s.dispatchEvent(new o.CustomEvent("uxp-effect:ship",{bubbles:!0}))}}:{},y=k=>{o.clearTimeout(d),f=!1,u?.dispose(),g.replaceChildren(),h(),u=oc[sn(i)](g,{delay:3600,...M(sn(i),!0)}),u.replay?.(k?-60:.05)}';
if (source.split(adapterOld).length !== 2) {
  console.error("Could not find the expected UX Pilot component-adapter marker. No changes were written.");
  process.exit(1);
}
source = source.replace(adapterOld, adapterNew);
const backup = file + ".original";
if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);
fs.writeFileSync(file, source);
console.log("Patched original UX Pilot engine with PhysSim event bridges. Original backup: " + backup);
