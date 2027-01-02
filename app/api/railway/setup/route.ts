import {randomBytes} from "node:crypto";
import {instance,railwayAddresses,railway,configured,railwayService} from "../../../../lib/hosting";
import {sessionBinding,withSession} from "../../../../lib/vercel-session";
import {localBrowser} from "../../../../lib/render";
import {repositoryId} from "../../../../lib/repository";
import {uploadBudget} from "../../../../lib/admission";
import {generated,managed} from "../../../../lib/settings";
const limit=uploadBudget(10);
const busy=new Set<string>();
const reply=(state:string)=>Response.json({state},{headers:{"Cache-Control":"no-store"}});
const allowed=[...managed,"DATABASE","COOKIE_SECURE","FLASK_DEBUG"];
export function POST(req:Request){
  return withSession(req,async()=>{
    const {serviceId,environmentId}=instance();
    const destination=serviceId+"."+environmentId;
    const header=(k:string)=>req.headers.get("x-launchpad-"+k);
    const action=header("confirm"),domain=action==="create-public-address-accept-charges",volume=action==="create-volume-accept-charges",repo=header("github");
    if(!localBrowser(req)||!configured("railway")||!limit(Date.now())||busy.has(destination)||
      !repo||repositoryId("https://github.com/"+repo)!==repo||destination!==header("target")||
      (header("account")??"")!==sessionBinding("railway")||(!domain&&!volume&&action!=="create-production-setting")||
      req.headers.get("content-type")!=="application/json"||req.headers.has("content-encoding")||
      !/^[1-9]\d{0,3}$/.test(req.headers.get("content-length")??"")||
      Number(req.headers.get("content-length"))>5000)return reply("blocked");
    busy.add(destination);
    const signal=AbortSignal.any([req.signal,AbortSignal.timeout(15000)]);
    try{
      const {key,value,generate}=await req.json();
      if(!domain&&!volume&&(!allowed.includes(key)||typeof generate!=="boolean"||
        (generate?!generated.includes(key)||value!==undefined:typeof value!=="string"||!value.trim()||value.length>4096||value.includes("${{"))))return reply("blocked");
      if(!domain&&!volume&&((key==="DATABASE"&&!/^\/data\/[a-zA-Z0-9_-]{1,60}\.(db|sqlite3?)$/.test(value))||
        (key==="COOKIE_SECURE"&&value!=="1")||(key==="FLASK_DEBUG"&&value!=="0")))return reply("blocked");
      const service=await railwayService(signal);
      if(service?.source?.repo?.replace(/^https:\/\/github\.com\//i,"").replace(/\.git$/i,"").toLowerCase()!==repo.toLowerCase()||
        !["/","",null].includes(service.rootDirectory))return reply("blocked");
      const projectId=(await railway("query($id:String!){service(id:$id){projectId}}",{id:serviceId},signal)).service?.projectId;
      if(typeof projectId!=="string"||!projectId)return reply("blocked");
      const input={projectId,serviceId,environmentId};
      if(domain){
        const current=await railwayAddresses(projectId,signal);
        if(current.count)return reply("exists");
        const result=await railway("mutation($input:ServiceDomainCreateInput!){serviceDomainCreate(input:$input){domain}}",
          {input:{serviceId,environmentId}},signal);
        return reply(/^[a-z0-9-]+\.up\.railway\.app$/.test(result.serviceDomainCreate?.domain)?"created":"unknown");
      }
      if(volume){
        // Never attach a second volume automatically. No deletion or migration operations.
        const volumes=(await railway("query($id:String!){project(id:$id){volumes{edges{node{id}}}}}",{id:projectId},signal)).project?.volumes?.edges;
        if(!Array.isArray(volumes)||volumes.length)return reply("exists");
        const result=await railway("mutation($input:VolumeCreateInput!){volumeCreate(input:$input){id}}",{input:{...input,mountPath:"/data"}},signal);
        return reply(result.volumeCreate?.id?"created":"unknown");
      }
      const current=(await railway("query($projectId:String!,$environmentId:String!,$serviceId:String){variables(projectId:$projectId,environmentId:$environmentId,serviceId:$serviceId,unrendered:true)}",input,signal)).variables;
      if(!current||typeof current!=="object"||Array.isArray(current))return reply("unknown");
      if(Object.hasOwn(current,key))return reply("exists");
      const result=await railway("mutation($input:VariableUpsertInput!){variableUpsert(input:$input)}",
        {input:{...input,name:key,value:generate?randomBytes(32).toString("hex"):value,skipDeploys:true}},signal);
      return reply(result.variableUpsert===true?"created":"unknown");
    }catch{return reply("unknown");}finally{busy.delete(destination);}
  });
}
