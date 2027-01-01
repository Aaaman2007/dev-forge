import {uploadBudget} from "../../../lib/admission";
import {configured,provider} from "../../../lib/hosting";
import {localBrowser} from "../../../lib/render";
import {credentials,vercelProject,withSession} from "../../../lib/vercel-session";
import {demoHost,vercelHost} from "../../../lib/live";
import {sensitiveLabel} from "../../../lib/privacy";
import {probe} from "../../../lib/publish";

const admit=uploadBudget(12);
const reply=(state:string,more:object={})=>Response.json({state,...more},{headers:{"Cache-Control":"no-store"}});

async function verify(req:Request){
  if(!localBrowser(req) || (req.body && req.headers.get("content-length")!=="0"))return reply("local");
  if(!admit(Date.now()))return reply("limit");
  const id=req.headers.get("x-launchpad-deployment");
  let host=vercelHost(req.headers.get("x-launchpad-host")??"");
  if(id!==null ? (!/^dpl_[A-Za-z0-9]{1,100}$/.test(id) || req.headers.has("x-launchpad-host")) : !host)
    return reply("invalid");
  const demo=!id && host===demoHost;
  const signal=AbortSignal.any([req.signal,AbortSignal.timeout(15000)]);
  let name:string|undefined;
  if(!demo){
    if(!configured("vercel"))return reply("connect");
    try{
      const r=await provider("vercel","/v13/deployments/"+(id??host),signal);
      if(!r.ok){await r.body?.cancel();return reply([403,404].includes(r.status)?"access":"unavailable");}
      const d=await r.json();
      const project=vercelProject(),team=credentials()?.team;
      if(typeof d.id!=="string" || !/^dpl_[a-zA-Z0-9]+$/.test(d.id) ||
        (project && (d.projectId??d.project?.id)!==project) ||
        (team && (d.teamId??d.team?.id) && (d.teamId??d.team.id)!==team) ||
        (id ? id!==d.id : d.url!==host && !(Array.isArray(d.alias)&&d.alias.includes(host))))return reply("access");
      if(d.readyState!=="READY")return reply(["ERROR","BLOCKED","CANCELED"].includes(d.readyState)?"failed":"pending");
      if(id){
        // An alias can move between versions. Only use one when the provider lists it on this release.
        const aliases=Array.isArray(d.alias)?d.alias.filter((v:unknown)=>typeof v==="string" && vercelHost(v)===v):[];
        const candidate=d.target==="production"?aliases.find((v:string)=>v===d.name+".vercel.app")??aliases[0]:undefined;
        host=candidate??(typeof d.url==="string"?vercelHost(d.url):undefined);
      }
      if(typeof d.name==="string" && !sensitiveLabel(d.name) && /^[a-z0-9._-]{1,100}$/.test(d.name))name=d.name;
    }catch{return reply("unavailable");}
  }
  if(!host)return reply("unverified");
  const url="https://"+host;
  const start=Date.now();
  const ok=await probe(url,signal,"/",demo?"Today’s menu":"");
  const details={demo,name,...(id?{id}:{}),elapsed:Date.now()-start};
  return ok?reply("verified",{...details,url}):reply("unverified",details);
}
export function POST(req:Request){return withSession(req,()=>verify(req));}
