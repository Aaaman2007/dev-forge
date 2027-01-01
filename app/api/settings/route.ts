import {randomBytes} from "node:crypto";
import {localBrowser} from "../../../lib/render";
import {sessionBinding,vercelProject,withSession} from "../../../lib/vercel-session";
import {configured,provider,json} from "../../../lib/hosting";
import {generated,managed} from "../../../lib/settings";
import {uploadBudget} from "../../../lib/admission";

const admit=uploadBudget(8);
const reply=(state:string)=>Response.json({state},{headers:{"Cache-Control":"no-store"}});
export function POST(req:Request){
  return withSession(req,async()=>{
    const target=vercelProject();
    if(!localBrowser(req)||!admit(Date.now())||!target||!configured("vercel")||
      target!==req.headers.get("x-launchpad-target")||
      (req.headers.get("x-launchpad-account")??"")!==sessionBinding()||
      req.headers.get("x-launchpad-confirm")!=="create-production-setting"||
      req.headers.get("content-type")!=="application/json"||req.headers.has("content-encoding")||
      !/^[1-9]\d{0,3}$/.test(req.headers.get("content-length")??"")||
      Number(req.headers.get("content-length"))>5000)return reply("blocked");
    const signal=AbortSignal.any([req.signal,AbortSignal.timeout(12000)]);
    try{
      const {key,value,generate}=await req.json();
      if(!managed.includes(key)||typeof generate!=="boolean"||
        (generate?!generated.includes(key)||value!==undefined:typeof value!=="string"||!value.trim()||value.length>4096))return reply("blocked");
      const project=await json(await provider("vercel","/v9/projects/"+target,signal));
      if(project.id!==target)return reply("blocked");
      const r=await provider("vercel","/v10/projects/"+target+"/env",signal,"POST",JSON.stringify({
        key,value:generate?randomBytes(32).toString("hex"):value,type:"sensitive",target:["production"]
      }));
      if(!r.ok){await r.body?.cancel();return reply(r.status===409?"exists":"unknown");}
      const data=await r.json();
      return reply(data?.key===key||data?.created?.some((item:{key:string})=>item.key===key)?"created":"unknown");
    }catch{return reply("unknown");}
  });
}
