import {uploadBudget} from "../../../lib/admission";
import {configured,provider} from "../../../lib/hosting";
import {localBrowser} from "../../../lib/render";
import {credentials,vercelProject,withSession} from "../../../lib/vercel-session";
import {demoHost,vercelHost} from "../../../lib/live";
import {probe} from "../../../lib/publish";

const admit=uploadBudget(12);
const reply=(state:string,more:object={})=>Response.json({state,...more},{headers:{"Cache-Control":"no-store"}});

async function verify(req:Request){
  if(!localBrowser(req) || (req.body && req.headers.get("content-length")!=="0"))return reply("local");
  if(!admit(Date.now()))return reply("limit");
  const host=vercelHost(req.headers.get("x-launchpad-host")??"");
  if(!host)return reply("invalid");
  const url="https://"+host;
  const demo=host===demoHost;
  const signal=AbortSignal.any([req.signal,AbortSignal.timeout(15000)]);
  let name:string|undefined;
  if(!demo){
    if(!configured("vercel"))return reply("connect");
    try{
      const r=await provider("vercel","/v13/deployments/"+host,signal);
      if(!r.ok){await r.body?.cancel();return reply([403,404].includes(r.status)?"access":"unavailable");}
      const d=await r.json();
      const project=vercelProject(),team=credentials()?.team;
      if(typeof d.id!=="string" || !/^dpl_[a-zA-Z0-9]+$/.test(d.id) ||
        (project && d.projectId!==project) || (team && d.team?.id && d.team.id!==team) ||
        (d.url!==host && !(Array.isArray(d.alias)&&d.alias.includes(host)))) return reply("access");
      if(d.readyState!=="READY")return reply(["ERROR","CANCELED"].includes(d.readyState)?"failed":"pending");
      if(typeof d.name==="string" && /^[a-z0-9._-]{1,100}$/.test(d.name))name=d.name;
    }catch{return reply("unavailable");}
  }
  const start=Date.now();
  const ok=await probe(url,signal,"/",demo?"Today’s menu":"");
  const details={demo,name,elapsed:Date.now()-start};
  return ok?reply("verified",{...details,url}):reply("unverified",details);
}
export function POST(req:Request){return withSession(req,()=>verify(req));}
