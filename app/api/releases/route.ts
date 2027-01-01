import {uploadBudget} from "../../../lib/admission";
import {configured,provider} from "../../../lib/hosting";
import {localBrowser} from "../../../lib/render";
import {credentials,vercelProject,withSession} from "../../../lib/vercel-session";
import {sensitiveLabel} from "../../../lib/privacy";
import type {Release} from "../../../lib/live";

const admit=uploadBudget(15);
const reply=(state:string,items:Release[]=[])=>Response.json({state,items},{headers:{"Cache-Control":"no-store"}});
const phases=new Set(["QUEUED","INITIALIZING","BUILDING","READY","ERROR","BLOCKED","CANCELED"]);

async function list(req:Request){
  if(!localBrowser(req))return reply("local");
  if(!admit(Date.now()))return reply("limit");
  if(!configured("vercel"))return reply("connect");
  const project=vercelProject(), team=credentials()?.team;
  const query=new URLSearchParams({limit:"10"});
  if(project)query.set("projectId",project);
  try{
    const signal=AbortSignal.any([req.signal,AbortSignal.timeout(10000)]);
    const r=await provider("vercel","/v7/deployments?"+query,signal);
    if(!r.ok){
      await r.body?.cancel();
      return reply(r.status===429?"limit":[401,403].includes(r.status)?"access":"unavailable");
    }
    const {deployments}=await r.json();
    if(!Array.isArray(deployments))return reply("unavailable");
    const items:Release[]=[];
    for(const d of deployments.slice(0,10)){
      if(!d || project && (d.projectId??d.project?.id)!==project ||
        team && (d.teamId??d.team?.id) && (d.teamId??d.team.id)!==team)continue;
      const id=d.uid??d.id;
      if(typeof id!=="string" || !/^dpl_[A-Za-z0-9]{1,100}$/.test(id))continue;
      const phase=d.readyState??d.state;
      const created=Number(d.created??d.createdAt);
      const name=typeof d.name==="string" && /^[a-z0-9._-]{1,100}$/.test(d.name) && !sensitiveLabel(d.name)?d.name:null;
      items.push({id,name,phase:phases.has(phase)?phase:"UNKNOWN",
        production:d.target==="production",created:Number.isSafeInteger(created)&&created>0&&created<8640000000000000?created:null});
    }
    if(!items.length && deployments.length)return reply("access");
    return reply("ok",items);
  }catch{return reply("unavailable");}
}
export function POST(req:Request){return withSession(req,()=>list(req));}
