import {chromium} from "playwright-core";
import {localBrowser} from "../../../lib/render";
import {inspect,plan} from "../../../lib/browser-check";
import {uploadBudget} from "../../../lib/admission";

export const runtime="nodejs";
const admit=uploadBudget(4);
let busy=false;
const reply=(state:string,results:unknown[]=[])=>Response.json({state,results},{headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
  const origin=process.env.LAUNCHPAD_BROWSER_ORIGIN;
  if(!localBrowser(request) || !origin || !/^https:\/\/[a-z0-9-]+\.(?:vercel\.app|onrender\.com|netlify\.app|up\.railway\.app)$/.test(origin) ||
     request.headers.get("x-launchpad-origin")!==origin || request.headers.get("x-launchpad-confirm")!=="inspect-public-pages")
    return reply("off");
  if(busy||!admit(Date.now()))return reply("busy");
  busy=true;
  let browser:import("playwright-core").Browser|undefined;
  try{
    const steps=plan(process.env.LAUNCHPAD_BROWSER_STEPS);
    browser=await chromium.launch({chromiumSandbox:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",env:{PATH:process.env.PATH},timeout:10000});
    const signal=AbortSignal.any([request.signal,AbortSignal.timeout(30000)]);
    signal.addEventListener("abort",()=>void browser?.close().catch(()=>{}),{once:true});
    const context=await browser.newContext({serviceWorkers:"block",acceptDownloads:false});
    const results=await inspect(context,origin,steps,signal);
    return reply(results.every(r=>r.ok)?"passed":"failed",results);
  }catch{return reply("unavailable");}
  finally{await browser?.close().catch(()=>{});busy=false;}
}
